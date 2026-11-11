import { Router } from 'express';
import { validateQuery } from './middleware/validateQuery.ts';
import { weatherRequestSchema } from './schemas/weatherRequestSchema.ts';
import { getWeather } from './weatherController.ts';

const weatherRouter = Router();
weatherRouter.get('/weather', validateQuery(weatherRequestSchema), getWeather);

export { weatherRouter };
