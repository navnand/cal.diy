import { isPageAddressEmail, PAGE_ADDRESS_EMAIL_DOMAIN } from "@calcom/features/eventtypes/lib/pageAddress";
import { WEBAPP_URL } from "@calcom/lib/constants";
import prisma from "@calcom/prisma";
import type { TrpcSessionUser } from "../../../types";

type SharedWithMeOptions = {
  ctx: { user: Pick<NonNullable<TrpcSessionUser>, "id" | "role"> };
};

/**
 * Personal event types someone else owns that list the signed-in person as a host, plus every
 * combined page for admins. Only admins can edit combined pages; the rest is read only.
 */
export const sharedWithMeHandler = async ({ ctx }: SharedWithMeOptions) => {
  const isAdmin = ctx.user.role === "ADMIN";
  const eventTypes = await prisma.eventType.findMany({
    where: {
      teamId: null,
      userId: { not: ctx.user.id },
      OR: [
        { hosts: { some: { userId: ctx.user.id } } },
        ...(isAdmin ? [{ owner: { email: { endsWith: `@${PAGE_ADDRESS_EMAIL_DOMAIN}` } } }] : []),
      ],
    },
    orderBy: { title: "asc" },
    select: {
      id: true,
      title: true,
      slug: true,
      length: true,
      hidden: true,
      schedulingType: true,
      owner: { select: { name: true, username: true, email: true } },
      hosts: { select: { user: { select: { id: true, name: true, email: true } } } },
    },
  });

  return eventTypes.map((eventType) => {
    const isCombined = isPageAddressEmail(eventType.owner?.email);
    return {
      id: eventType.id,
      title: eventType.title,
      length: eventType.length,
      hidden: eventType.hidden,
      anyoneFree: eventType.schedulingType !== "COLLECTIVE",
      ownerName: isCombined ? null : (eventType.owner?.name ?? eventType.owner?.username ?? null),
      canEdit: isCombined && isAdmin,
      url: eventType.owner?.username ? `${WEBAPP_URL}/${eventType.owner.username}/${eventType.slug}` : null,
      people: eventType.hosts
        .map((host) => host.user)
        .map((user) => ({ id: user.id, name: user.name ?? user.email, isYou: user.id === ctx.user.id })),
    };
  });
};
