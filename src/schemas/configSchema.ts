import { z } from 'zod';

// Settings the app needs to handle requests (validated whenever the app is imported).
export const appConfigSchema = z.object({
  weather: z.object({
    apiKey: z.string().trim().min(1, 'weather.apiKey is required'),
  }),
});

// Settings only the HTTPS server entry point needs (validated in index.ts).
export const serverConfigSchema = z.object({
  port: z.number().int().min(1).max(65535),
  tls: z.object({
    keyFile: z.string().min(1),
    certFile: z.string().min(1),
  }),
});
