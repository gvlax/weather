import express from 'express';
import { weatherRouter } from './weatherRouter.ts';

export const app = express();

app.use(weatherRouter);
app.use((_request, response) => {
  response.status(404).json({ error: 'Not found' });
});