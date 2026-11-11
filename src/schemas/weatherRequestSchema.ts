import { z } from 'zod';

export const weatherRequestSchema = z.object({
  country: z.string().trim().min(1),
  city: z.string().trim().min(1),
  days: z.coerce.number().int().positive().default(1),
});
