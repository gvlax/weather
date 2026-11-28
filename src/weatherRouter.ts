import { Router } from 'express';
import { validateQuery } from './middleware/validateQuery.ts';
import { forecastRequestSchema } from './schemas/forecastRequestSchema.ts';
import { weatherRequestSchema } from './schemas/weatherRequestSchema.ts';
import { getDashboard, getWeather } from './weatherController.ts';

const weatherRouter = Router();
weatherRouter.get('/weather', validateQuery(weatherRequestSchema), getWeather);
weatherRouter.get('/forecast', validateQuery(forecastRequestSchema), getDashboard);

export { weatherRouter };
