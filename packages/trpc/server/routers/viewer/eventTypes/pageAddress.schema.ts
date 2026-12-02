import { z } from "zod";

export const ZMakeCombinedPageInputSchema = z.object({
  id: z.number().int(),
  address: z.string().min(1).max(40),
  slug: z.string().min(1).max(100),
});

export type TMakeCombinedPageInputSchema = z.infer<typeof ZMakeCombinedPageInputSchema>;

export const ZSetPageAddressInputSchema = z.object({
  id: z.number().int(),
  address: z.string().min(1).max(40),
});

export type TSetPageAddressInputSchema = z.infer<typeof ZSetPageAddressInputSchema>;
