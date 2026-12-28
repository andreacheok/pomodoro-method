import { useEffect, useState } from 'react'

/*
 * Where the visitor is comes from their IP address, through geojs.io. The
 * weather comes from open-meteo.com. Both are free and need no key. If geojs.io
 * can't be reached, for example because of an ad blocker, the city in the
 * computer's time zone is used instead.
 */
const REFRESH = 30 * 60_000
/** How long to wait for an answer before giving up. */
const PATIENCE = 6000

/** Short names for Canadian provinces and US states: "vancouver, bc". */
const REGIONS =
  'Alberta:ab,British Columbia:bc,Manitoba:mb,New Brunswick:nb,Newfoundland and Labrador:nl,Nova Scotia:ns,Northwest Territories:nt,Nunavut:nu,Ontario:on,Prince Edward Island:pe,Quebec:qc,Saskatchewan:sk,Yukon:yt,Alabama:al,Alaska:ak,Arizona:az,Arkansas:ar,California:ca,Colorado:co,Connecticut:ct,Delaware:de,Florida:fl,Georgia:ga,Hawaii:hi,Idaho:id,Illinois:il,Indiana:in,Iowa:ia,Kansas:ks,Kentucky:ky,Louisiana:la,Maine:me,Maryland:md,Massachusetts:ma,Michigan:mi,Minnesota:mn,Mississippi:ms,Missouri:mo,Montana:mt,Nebraska:ne,Nevada:nv,New Hampshire:nh,New Jersey:nj,New Mexico:nm,New York:ny,North Carolina:nc,North Dakota:nd,Ohio:oh,Oklahoma:ok,Oregon:or,Pennsylvania:pa,Rhode Island:ri,South Carolina:sc,South Dakota:sd,Tennessee:tn,Texas:tx,Utah:ut,Vermont:vt,Virginia:va,Washington:wa,West Virginia:wv,Wisconsin:wi,Wyoming:wy,District of Columbia:dc'
const SHORT = new Map(REGIONS.split(',').map((pair) => pair.split(':') as [string, string]))

type Place = {
  city: string
  region?: string
  country?: string
  countryCode?: string
  latitude: number
  longitude: number
}

export type Weather = { place: string; sky: string | null }

const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? ''
const timeZoneCity = (timeZone.split('/').pop() ?? '').replaceAll('_', ' ')

/** "vancouver, bc" in Canada and the US, "paris, france" everywhere else. */
function nameOf({ city, region = '', country, countryCode }: Place) {
  // Some answers spell Quebec with an accent.
  const plain = region.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const local = countryCode === 'CA' || countryCode === 'US'
  const area = (local && SHORT.get(plain)) || country
  return (area ? `${city}, ${area}` : city).toLowerCase()
}

/** Weather codes: https://open-meteo.com/en/docs */
function describeSky(code: number, day: boolean) {
  if (code <= 1) return day ? 'sunny' : 'clear'
  if (code === 2) return 'partly cloudy'
  if (code === 3) return 'cloudy'
  if (code <= 48) return 'foggy'
  if (code <= 57) return 'drizzly'
  if (code <= 67) return 'rainy'
  if (code <= 77) return 'snowy'
  if (code <= 82) return 'rainy'
  if (code <= 86) return 'snowy'
  return 'stormy'
}

async function ask(url: string, stop: AbortSignal) {
  const signal = AbortSignal.any([stop, AbortSignal.timeout(PATIENCE)])
  const answer = await fetch(url, { signal })
  if (!answer.ok) throw new Error(`${url} answered ${answer.status}`)
  return answer.json()
}

async function placeFromIp(stop: AbortSignal): Promise<Place> {
  const found = await ask('https://get.geojs.io/v1/ip/geo.json', stop)
  if (!found.city) throw new Error('No city for this address')
  return {
    city: found.city,
    region: found.region,
    country: found.country,
    countryCode: found.country_code,
    latitude: Number(found.latitude),
    longitude: Number(found.longitude),
  }
}

async function placeFromTimeZone(stop: AbortSignal): Promise<Place> {
  const query = new URLSearchParams({ name: timeZoneCity, count: '10', language: 'en' })
  const url = `https://geocoding-api.open-meteo.com/v1/search?${query}`
  const places: (Record<string, string> & { latitude: number; longitude: number })[] =
    (await ask(url, stop)).results ?? []
  const found = places.find((place) => place.timezone === timeZone) ?? places[0]
  if (!found) throw new Error('No city for this time zone')
  return {
    city: found.name,
    region: found.admin1,
    country: found.country,
    countryCode: found.country_code,
    latitude: found.latitude,
    longitude: found.longitude,
  }
}

async function skyOver({ latitude, longitude }: Place, stop: AbortSignal) {
  const query = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: 'weather_code,is_day',
  })
  const { current } = await ask(`https://api.open-meteo.com/v1/forecast?${query}`, stop)
  return describeSky(current.weather_code, current.is_day === 1)
}

export function useWeather() {
  const [weather, setWeather] = useState<Weather | null>(null)

  useEffect(() => {
    const stop = new AbortController()
    let place: Place | null = null
    const update = async () => {
      let sky: string | null = null
      try {
        place ??= await placeFromIp(stop.signal).catch(() => placeFromTimeZone(stop.signal))
        sky = await skyOver(place, stop.signal)
      } catch {
        // Offline: still say where, just not what it's like outside.
      }
      if (stop.signal.aborted) return
      const name = place ? nameOf(place) : timeZoneCity.toLowerCase()
      setWeather((old) => (sky || !old ? { place: name, sky } : old))
    }
    update()
    const id = setInterval(update, REFRESH)
    return () => {
      stop.abort()
      clearInterval(id)
    }
  }, [])

  return weather
}
