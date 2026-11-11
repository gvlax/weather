import type { RequestHandler } from 'express';
import { z } from 'zod';

export const validateQuery = <S extends z.ZodType>(
  schema: S,
): RequestHandler<Record<string, string>, unknown, unknown, unknown, { query: z.output<S> }> =>
  (request, response, next) => {
    const result = schema.safeParse(request.query);
    if (!result.success) {
      response.status(400).json({ error: 'Invalid request', details: z.flattenError(result.error).fieldErrors });
      return;
    }
    response.locals.query = result.data;
    next();
  };
