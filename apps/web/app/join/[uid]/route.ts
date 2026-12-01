import process from "node:process";
import { WEBAPP_URL } from "@calcom/lib/constants";
import { getJoinTarget } from "@calcom/lib/joinLink";
import prisma from "@calcom/prisma";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Sends a booking's join link to its current meeting when it is time, else to the booking page. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ uid: string }> }) {
  const { uid } = await params;
  const booking = await prisma.booking.findUnique({
    where: { uid },
    select: { status: true, startTime: true, endTime: true, metadata: true, location: true },
  });
  if (!booking) return new NextResponse("Not found", { status: 404 });

  const metadata = booking.metadata;
  const videoCallUrl =
    metadata && typeof metadata === "object" && !Array.isArray(metadata) ? metadata.videoCallUrl : undefined;
  const target = getJoinTarget({
    now: new Date(),
    status: booking.status,
    startTime: booking.startTime,
    endTime: booking.endTime,
    videoCallUrl,
    location: booking.location,
    bookingPageUrl: `${WEBAPP_URL}/booking/${encodeURIComponent(uid)}`,
    joinLinkBase: process.env.JOIN_LINK_BASE,
  });
  const response = NextResponse.redirect(target, 302);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
