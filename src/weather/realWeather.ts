import type { Weather } from '../world/sky';

/**
 * La vraie météo, grâce au service gratuit Open-Meteo (https://open-meteo.com),
 * qui ne demande ni compte ni clé. On cherche d'abord la ville, puis le temps actuel.
 */

export interface Place {
  name: string;
  country: string;
  latitude: number;
  longitude: number;
}

export interface CurrentWeather {
  weather: Weather;
  isDay: boolean;
  temperature: number;
}

/** Trouve une ville par son nom. */
export async function findPlace(city: string): Promise<Place | null> {
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.searchParams.set('name', city);
  url.searchParams.set('count', '1');
  url.searchParams.set('language', 'fr');
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Recherche de la ville impossible (${response.status})`);
  const data = (await response.json()) as { results?: { name: string; country?: string; latitude: number; longitude: number }[] };
  const first = data.results?.[0];
  if (!first) return null;
  return { name: first.name, country: first.country ?? '', latitude: first.latitude, longitude: first.longitude };
}

/**
 * Traduit le code météo international (WMO) en un de nos temps.
 * https://open-meteo.com/en/docs (« WMO Weather interpretation codes »)
 */
export function weatherFromCode(code: number, cloudCover: number): Weather {
  if (code >= 95) return 'orage';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'neige';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'pluie';
  if (code === 45 || code === 48) return 'brouillard';
  if (code === 3) return 'couvert';
  if (code === 2 || cloudCover > 40) return 'nuageux';
  return 'soleil';
}

/** Le temps qu'il fait en ce moment à un endroit. */
export async function fetchCurrentWeather(place: Place): Promise<CurrentWeather> {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.searchParams.set('latitude', String(place.latitude));
  url.searchParams.set('longitude', String(place.longitude));
  url.searchParams.set('current', 'weather_code,cloud_cover,is_day,temperature_2m');
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Météo indisponible (${response.status})`);
  const data = (await response.json()) as {
    current: { weather_code: number; cloud_cover: number; is_day: number; temperature_2m: number };
  };
  const c = data.current;
  return { weather: weatherFromCode(c.weather_code, c.cloud_cover), isDay: c.is_day === 1, temperature: c.temperature_2m };
}
