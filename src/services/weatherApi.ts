import config from 'config';

const baseUrl = 'https://freeopenapi.dev/api/v1/weather';

export class WeatherError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function weatherApi<T>(path: string, params: Record<string, string>): Promise<T> {
  const apiKey = config.get<string>('weather.apiKey');
  if (!apiKey) {
    throw new WeatherError('Weather API key is not configured', 500);
  }

  try {
    const response = await fetch(`${baseUrl}/${path}?${new URLSearchParams(params)}`, {
      headers: { 'X-Api-Key': apiKey },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      throw new WeatherError('Weather provider request failed', 502);
    }
    return await response.json() as T;
  } catch (error) {
    if (error instanceof WeatherError) throw error;
    throw new WeatherError('Weather provider is unavailable', 502);
  }
}