import { z } from "zod";

export const ZChangeOwnerInputSchema = z.object({
  bookingUid: z.string().min(1),
  newOwnerId: z.number().int(),
  reason: z.string().max(500).nullish(),
});

export type TChangeOwnerInputSchema = z.infer<typeof ZChangeOwnerInputSchema>;

export const ZChangeOwnerOptionsInputSchema = z.object({
  bookingUid: z.string().min(1),
});

export type TChangeOwnerOptionsInputSchema = z.infer<typeof ZChangeOwnerOptionsInputSchema>;
