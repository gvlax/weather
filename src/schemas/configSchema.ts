import { z } from 'zod';

export const configSchema = z.object({
  port: z.coerce.number().int().min(1).max(65535),
  weather: z.object({
    apiKey: z.string().trim().min(1, 'weather.apiKey is required'),
  }),
  tls: z.object({
    keyFile: z.string().min(1),
    certFile: z.string().min(1),
  }),
});

export type AppConfig = z.infer<typeof configSchema>;
