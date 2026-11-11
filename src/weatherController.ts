import type { Request, Response } from 'express';
import { z } from 'zod';
import { getCoordinates } from './services/geocode.ts';
import { getForecast } from './services/forecast.ts';
import { WeatherError } from './services/weatherApi.ts';
import { weatherRequestSchema } from './schemas/weatherRequestSchema.ts';

export async function getWeather(request: Request, response: Response): Promise<void> {
  try {
    const { country, city, days } = weatherRequestSchema.parse(request.query);
    const location = await getCoordinates(city, country);
    const forecast = await getForecast(location.latitude, location.longitude, days);

    response.json({
      location: { city: location.name, country: location.country },
      forecast,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      response.status(400).json({ error: 'Invalid request', details: z.flattenError(error).fieldErrors });
      return;
    }
    const status = error instanceof WeatherError ? error.status : 502;
    response.status(status).json({
      error: error instanceof WeatherError ? error.message : 'Weather provider is unavailable',
    });
  }
}
