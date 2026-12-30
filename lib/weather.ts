export type Weather = { place: string; tempC: number; condition: string };

/** Today's temperature for a city, from Open-Meteo (no key; free for non-commercial use). */
export async function fetchWeather(city: string): Promise<Weather> {
  const get = async (url: string) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error('The weather service is not answering.');
    return res.json();
  };
  const geo = await get(`https://geocoding-api.open-meteo.com/v1/search?count=1&name=${encodeURIComponent(city.trim())}`);
  const hit = geo.results?.[0];
  if (!hit) throw new Error('City not found. Check the spelling.');
  const now = await get(`https://api.open-meteo.com/v1/forecast?latitude=${hit.latitude}&longitude=${hit.longitude}&current=temperature_2m,precipitation`);
  const tempC = Math.round(now.current.temperature_2m);
  return { place: hit.name, tempC, condition: now.current.precipitation > 0 ? 'rainy' : 'dry' };
}
