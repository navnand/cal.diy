import {
  checkPageAddress,
  isPageAddressEmail,
  normalizePageAddress,
  pageAddressEmail,
} from "@calcom/features/eventtypes/lib/pageAddress";
import slugify from "@calcom/lib/slugify";
import type { PrismaClient } from "@calcom/prisma";
import { Prisma } from "@calcom/prisma/client";
import { SchedulingType } from "@calcom/prisma/enums";
import { TRPCError } from "@trpc/server";

import type { TrpcSessionUser } from "../../../types";
import type { TMakeCombinedPageInputSchema, TSetPageAddressInputSchema } from "./pageAddress.schema";

type Ctx = {
  user: Pick<NonNullable<TrpcSessionUser>, "id" | "role">;
  prisma: PrismaClient;
};

type Tx = Prisma.TransactionClient;

const fail = (code: TRPCError["code"], message: string) => new TRPCError({ code, message });

function checkAdmin(ctx: Ctx) {
  if (ctx.user.role !== "ADMIN") throw fail("FORBIDDEN", "page_address_admins_only");
}

function readAddress(raw: string) {
  const address = normalizePageAddress(raw);
  const check = checkPageAddress(address);
  if (check === "bad") throw fail("BAD_REQUEST", "page_address_bad");
  if (check === "reserved") throw fail("BAD_REQUEST", "page_address_reserved");
  return address;
}

/** Returns the id of the address account for `address`, creating it when there is none. */
async function addressAccountId(tx: Tx, address: string, timeZone: string) {
  const existing = await tx.user.findFirst({
    where: { username: address },
    select: { id: true, email: true },
  });
  if (existing) {
    if (!isPageAddressEmail(existing.email)) throw fail("CONFLICT", "page_address_is_a_person");
    return existing.id;
  }
  const created = await tx.user.create({
    data: {
      username: address,
      email: pageAddressEmail(address),
      name: address,
      timeZone,
      completedOnboarding: true,
      emailVerified: new Date(),
    },
    select: { id: true },
  });
  return created.id;
}

async function checkSlugFree(tx: Tx, ownerId: number, slug: string) {
  const taken = await tx.eventType.findFirst({ where: { userId: ownerId, slug }, select: { id: true } });
  if (taken) throw fail("CONFLICT", "page_address_taken");
}

const json = <T>(value: T | null) => (value === null ? Prisma.DbNull : (value as Prisma.InputJsonValue));

/** Copies a personal page to a new page owned by an address account, with the same people. */
export async function makeCombinedPageHandler({
  ctx,
  input,
}: {
  ctx: Ctx;
  input: TMakeCombinedPageInputSchema;
}) {
  checkAdmin(ctx);
  const address = readAddress(input.address);
  const slug = slugify(input.slug);
  if (!slug) throw fail("BAD_REQUEST", "page_address_bad_slug");

  const source = await ctx.prisma.eventType.findUnique({
    where: { id: input.id },
    include: {
      customInputs: true,
      hosts: { select: { userId: true } },
      owner: { select: { id: true, email: true, timeZone: true } },
    },
  });
  if (!source || source.teamId || !source.owner) throw fail("NOT_FOUND", "page_address_not_personal");
  if (isPageAddressEmail(source.owner.email)) throw fail("BAD_REQUEST", "page_address_already_combined");

  const {
    id: _id,
    customInputs,
    hosts,
    owner,
    userId: _userId,
    teamId: _teamId,
    parentId: _parentId,
    profileId: _profileId,
    scheduleId: _scheduleId,
    instantMeetingScheduleId: _instantMeetingScheduleId,
    restrictionScheduleId: _restrictionScheduleId,
    secondaryEmailId: _secondaryEmailId,
    slug: _slug,
    schedulingType: _schedulingType,
    locations,
    bookingFields,
    recurringEvent,
    metadata,
    bookingLimits,
    durationLimits,
    rrSegmentQueryValue,
    eventTypeColor,
    ...rest
  } = source;
  const scalars = { ...rest } as Record<string, unknown>;
  delete scalars.descriptionAsSafeHTML;

  const { apps: _apps, ...pageMetadata } = (metadata ?? {}) as Record<string, unknown>;
  const people = hosts.length ? hosts.map((host) => host.userId) : [owner.id];

  return await ctx.prisma.$transaction(async (tx) => {
    const ownerId = await addressAccountId(tx, address, owner.timeZone);
    await checkSlugFree(tx, ownerId, slug);
    const page = await tx.eventType.create({
      data: {
        ...(scalars as Omit<Prisma.EventTypeUncheckedCreateInput, "title" | "length">),
        title: source.title,
        length: source.length,
        slug,
        userId: ownerId,
        schedulingType: SchedulingType.ROUND_ROBIN,
        locations: json(locations),
        bookingFields: json(bookingFields),
        recurringEvent: json(recurringEvent),
        metadata: pageMetadata as Prisma.InputJsonValue,
        bookingLimits: json(bookingLimits),
        durationLimits: json(durationLimits),
        rrSegmentQueryValue: json(rrSegmentQueryValue),
        eventTypeColor: json(eventTypeColor),
        users: { connect: people.map((id) => ({ id })) },
        hosts: {
          create: people.map((userId) => ({ userId, isFixed: false, priority: 2, weight: 100 })),
        },
      },
      select: { id: true },
    });
    if (customInputs.length) {
      await tx.eventTypeCustomInput.createMany({
        data: customInputs.map(({ id: _inputId, options, ...input }) => ({
          ...input,
          options: options ?? undefined,
          eventTypeId: page.id,
        })),
      });
    }
    return { id: page.id, address, slug };
  });
}

/** Moves a combined page to another address, keeping its slug. */
export async function setPageAddressHandler({ ctx, input }: { ctx: Ctx; input: TSetPageAddressInputSchema }) {
  checkAdmin(ctx);
  const address = readAddress(input.address);

  const page = await ctx.prisma.eventType.findUnique({
    where: { id: input.id },
    select: {
      id: true,
      slug: true,
      owner: { select: { id: true, email: true, username: true, timeZone: true } },
    },
  });
  if (!page?.owner || !isPageAddressEmail(page.owner.email)) {
    throw fail("BAD_REQUEST", "page_address_not_combined");
  }
  const owner = page.owner;
  if (owner.username === address) return { id: page.id, address, slug: page.slug };

  return await ctx.prisma.$transaction(async (tx) => {
    const ownerId = await addressAccountId(tx, address, owner.timeZone);
    await checkSlugFree(tx, ownerId, page.slug);
    await tx.eventType.update({ where: { id: page.id }, data: { userId: ownerId } });
    return { id: page.id, address, slug: page.slug };
  });
}
