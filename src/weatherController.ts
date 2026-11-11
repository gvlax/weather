import type { Request, Response } from 'express';
import { getCoordinates } from './services/geocode.ts';
import { getForecast } from './services/forecast.ts';
import { WeatherError } from './services/weatherApi.ts';

export async function getWeather(request: Request, response: Response): Promise<void> {
  const { country, city, days = 1 } = request.query;

  if (typeof country !== 'string' || !country.trim() || typeof city !== 'string' || !city.trim()) {
    response.status(400).json({ error: 'country and city are required' });
    return;
  }

  try {
    const location = await getCoordinates(city.trim(), country.trim());
    const forecast = await getForecast(location.latitude, location.longitude,
      typeof days === 'string' ? parseInt(days, 10) : 1);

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