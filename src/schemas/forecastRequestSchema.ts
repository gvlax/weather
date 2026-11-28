import type { z } from 'zod';
import { weatherRequestSchema } from './weatherRequestSchema.ts';

export const forecastRequestSchema = weatherRequestSchema.pick({ country: true, city: true });

export type ForecastRequest = z.infer<typeof forecastRequestSchema>;
