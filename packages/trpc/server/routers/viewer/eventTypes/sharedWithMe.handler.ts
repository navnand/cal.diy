import { WEBAPP_URL } from "@calcom/lib/constants";
import prisma from "@calcom/prisma";
import type { TrpcSessionUser } from "../../../types";

type SharedWithMeOptions = {
  ctx: { user: Pick<NonNullable<TrpcSessionUser>, "id"> };
};

/** Personal event types someone else owns that list the signed-in person as a host. Read only. */
export const sharedWithMeHandler = async ({ ctx }: SharedWithMeOptions) => {
  const eventTypes = await prisma.eventType.findMany({
    where: {
      teamId: null,
      userId: { not: ctx.user.id },
      hosts: { some: { userId: ctx.user.id } },
    },
    orderBy: { title: "asc" },
    select: {
      id: true,
      title: true,
      slug: true,
      length: true,
      hidden: true,
      schedulingType: true,
      owner: { select: { name: true, username: true } },
      hosts: { select: { user: { select: { id: true, name: true, email: true } } } },
    },
  });

  return eventTypes.map((eventType) => ({
    id: eventType.id,
    title: eventType.title,
    length: eventType.length,
    hidden: eventType.hidden,
    anyoneFree: eventType.schedulingType !== "COLLECTIVE",
    ownerName: eventType.owner?.name ?? eventType.owner?.username ?? null,
    url: eventType.owner?.username ? `${WEBAPP_URL}/${eventType.owner.username}/${eventType.slug}` : null,
    people: eventType.hosts
      .map((host) => host.user)
      .map((user) => ({ id: user.id, name: user.name ?? user.email, isYou: user.id === ctx.user.id })),
  }));
};
