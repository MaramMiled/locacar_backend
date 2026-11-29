import { z } from "zod";

// URL params are strings: coerce "5" into the number 5
export const idParam = z.object({
  id: z.coerce.number().int().positive(),
});