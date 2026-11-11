import { Router } from 'express';
import { getWeather } from './weatherController.ts';

const weatherRouter = Router();
weatherRouter.get('/weather', getWeather);

export { weatherRouter };