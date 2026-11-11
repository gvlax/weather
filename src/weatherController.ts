import type { Request, Response } from 'express';
import { getCoordinates } from './services/geocode.ts';
import { getForecast } from './services/forecast.ts';
import { WeatherError } from './services/weatherApi.ts';
import type { WeatherRequest } from './schemas/weatherRequestSchema.ts';

export async function getWeather(
  _request: Request,
  response: Response<unknown, { query: WeatherRequest }>,
): Promise<void> {
  const { country, city, days } = response.locals.query;

  try {
    const location = await getCoordinates(city, country);
    const forecast = await getForecast(location.latitude, location.longitude, days);

    response.json({
      location: { city: location.name, country: location.country },
      forecast,
    });
  } catch (error) {
    const status = error instanceof WeatherError ? error.status : 502;
    response.status(status).json({
      error: error instanceof WeatherError ? error.message : 'Weather provider is unavailable',
    });
  }
}
