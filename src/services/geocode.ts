import { weatherApi, WeatherError } from './weatherApi.ts';

type Location = {
  name: string;
  country: string;
  countryCode: string;
  latitude: number;
  longitude: number;
};

export async function getCoordinates(city: string, country: string): Promise<Location> {
  const data = await weatherApi<{ results: Location[] }>(
    'geocode', { city },
  );
  const match = data.results?.find((location) =>
    location.country.toLowerCase() === country.toLowerCase() ||
    location.countryCode.toLowerCase() === country.toLowerCase()
  );
  if (!match) {
    throw new WeatherError('City not found in the requested country', 404);
  }
  return match;
}