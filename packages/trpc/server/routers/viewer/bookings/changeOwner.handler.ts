import {
  ChangeOwnerError,
  changeBookingOwner,
} from "@calcom/features/bookings/lib/changeOwner/changeBookingOwner";
import prisma from "@calcom/prisma";
import { SchedulingType } from "@calcom/prisma/enums";
import { TRPCError } from "@trpc/server";
import type { TrpcSessionUser } from "../../../types";
import type { TChangeOwnerInputSchema, TChangeOwnerOptionsInputSchema } from "./changeOwner.schema";

type Ctx = { user: Pick<NonNullable<TrpcSessionUser>, "id" | "role"> };

const toTrpcError = (error: unknown) => {
  if (error instanceof ChangeOwnerError) {
    return new TRPCError({ code: error.code, message: error.message });
  }
  return error;
};

/** Moves a booking to another person on its page. */
export const changeOwnerHandler = async ({ ctx, input }: { ctx: Ctx; input: TChangeOwnerInputSchema }) => {
  try {
    return await changeBookingOwner({
      bookingUid: input.bookingUid,
      newOwnerId: input.newOwnerId,
      reason: input.reason ?? null,
      actor: { id: ctx.user.id, isAdmin: ctx.user.role === "ADMIN" },
    });
  } catch (error) {
    throw toTrpcError(error);
  }
};

/** Lists who a booking can move to: the people on its page, for someone on the page or an admin. */
export const changeOwnerOptionsHandler = async ({
  ctx,
  input,
}: {
  ctx: Ctx;
  input: TChangeOwnerOptionsInputSchema;
}) => {
  const booking = await prisma.booking.findUnique({
    where: { uid: input.bookingUid },
    select: {
      userId: true,
      eventType: {
        select: {
          teamId: true,
          schedulingType: true,
          hosts: { select: { user: { select: { id: true, name: true, email: true, locked: true } } } },
        },
      },
    },
  });
  const eventType = booking?.eventType;
  if (!eventType || eventType.teamId || eventType.schedulingType !== SchedulingType.ROUND_ROBIN) {
    return { canChange: false, people: [] };
  }
  const people = eventType.hosts.map((host) => host.user).filter((user) => !user.locked);
  const canChange = ctx.user.role === "ADMIN" || people.some((person) => person.id === ctx.user.id);
  if (!canChange) return { canChange: false, people: [] };
  return {
    canChange: true,
    people: people.map((person) => ({
      id: person.id,
      name: person.name,
      email: person.email,
      isOwner: person.id === booking?.userId,
    })),
  };
};
