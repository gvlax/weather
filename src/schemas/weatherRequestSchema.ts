import { z } from 'zod';

export const weatherRequestSchema = z.object({
  country: z.string().trim().min(1),
  city: z.string().trim().min(1),
  days: z.string().regex(/^[1-9]\d*$/).default('1').transform(Number),
});

export type WeatherRequest = z.infer<typeof weatherRequestSchema>;
