import { weatherApi } from './weatherApi.ts';

export type Forecast = {
  latitude: number;
  longitude: number;
  timezone: string;
  current: Record<string, unknown>;
  daily: Record<string, unknown>[];
};

export function getForecast(latitude: number, longitude: number, days: number = 1): Promise<Forecast> {
  return weatherApi<Forecast>('forecast', {
    lat: String(latitude), lon: String(longitude), days: String(days),
  });
}