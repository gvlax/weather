import type { Request, Response } from 'express';
import { renderDashboard } from './dashboard.ts';
import { getCoordinates } from './services/geocode.ts';
import { getForecast } from './services/forecast.ts';
import { WeatherError } from './services/weatherApi.ts';
import type { ForecastRequest } from './schemas/forecastRequestSchema.ts';
import type { WeatherRequest } from './schemas/weatherRequestSchema.ts';

function sendError(response: Response, error: unknown): void {
  const status = error instanceof WeatherError ? error.status : 502;
  response.status(status).json({
    error: error instanceof WeatherError ? error.message : 'Weather provider is unavailable',
  });
}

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
    sendError(response, error);
  }
}

export async function getDashboard(
  _request: Request,
  response: Response<unknown, { query: ForecastRequest }>,
): Promise<void> {
  const { country, city } = response.locals.query;

  try {
    // Render before setting the content type, so an error still goes out as JSON.
    const html = renderDashboard(await getCoordinates(city, country));
    response.type('html').send(html);
  } catch (error) {
    sendError(response, error);
  }
}
