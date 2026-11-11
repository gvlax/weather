import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';

export const validateQuery = (schema: z.ZodType) =>
  (request: Request, response: Response, next: NextFunction): void => {
    const result = schema.safeParse(request.query);
    if (!result.success) {
      response.status(400).json({ error: 'Invalid request', details: z.flattenError(result.error).fieldErrors });
      return;
    }
    response.locals.query = result.data;
    next();
  };
