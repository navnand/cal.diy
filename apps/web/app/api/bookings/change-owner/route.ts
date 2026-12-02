import { timingSafeEqual } from "node:crypto";
import process from "node:process";
import {
  ChangeOwnerError,
  changeBookingOwner,
} from "@calcom/features/bookings/lib/changeOwner/changeBookingOwner";
import prisma from "@calcom/prisma";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

const bodySchema = z
  .object({
    bookingUid: z.string().min(1),
    newOwnerId: z.number().int().optional(),
    newOwnerEmail: z.string().email().optional(),
    reason: z.string().max(500).nullish(),
  })
  .refine((body) => body.newOwnerId !== undefined || body.newOwnerEmail !== undefined, {
    message: "newOwnerId or newOwnerEmail is required",
  });

const STATUS_FOR_CODE = { NOT_FOUND: 404, FORBIDDEN: 403, BAD_REQUEST: 400 } as const;

const hasSecret = (header: string | null, secret: string) => {
  const given = Buffer.from(header?.replace(/^Bearer\s+/i, "") ?? "");
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
};

/**
 * Moves a booking to another person on its page. Needs `Authorization: Bearer <BOOKING_OWNER_API_SECRET>`;
 * answers 404 when that setting is empty.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.BOOKING_OWNER_API_SECRET ?? "";
  if (!secret) return NextResponse.json({ message: "Not found" }, { status: 404 });
  if (!hasSecret(request.headers.get("authorization"), secret)) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: parsed.error.message }, { status: 400 });
  const { bookingUid, newOwnerId, newOwnerEmail, reason } = parsed.data;

  const ownerId =
    newOwnerId ??
    (
      await prisma.user.findFirst({
        where: { email: { equals: newOwnerEmail, mode: "insensitive" } },
        select: { id: true },
      })
    )?.id;
  if (!ownerId) return NextResponse.json({ message: "change_owner_not_on_page" }, { status: 400 });

  try {
    const result = await changeBookingOwner({ bookingUid, newOwnerId: ownerId, reason, actor: null });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ChangeOwnerError) {
      return NextResponse.json(
        { message: error.message, ...error.data },
        { status: STATUS_FOR_CODE[error.code] }
      );
    }
    throw error;
  }
}
