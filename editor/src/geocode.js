const NOMINATIM = 'https://nominatim.openstreetmap.org/search'
const PHOTON = 'https://photon.komoot.io/api/'
const GAP_MS = 1100

let lastLookup = 0

function addressQuery(input) {
  return [input.street, input.city, input.state, input.zip, input.country]
    .map((part) => String(part ?? '').trim())
    .filter(Boolean)
    .join(', ')
}

async function pace() {
  const wait = GAP_MS - (Date.now() - lastLookup)
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
  lastLookup = Date.now()
}

/**
 * One lookup when an editor asks. No autocomplete.
 * Nominatim first, then Photon. Returns null when nothing matches.
 */
export async function lookupAddress(input, fetchImpl = fetch) {
  const q = addressQuery(input)
  if (!q) return { error: 'Add a city or street before looking up coordinates.' }

  await pace()
  const nominatim = await lookupNominatim(q, fetchImpl)
  if (nominatim) return { place: nominatim }
  const photon = await lookupPhoton(q, fetchImpl)
  if (photon) return { place: photon }
  return { error: "We couldn't find that address. Paste coordinates from a map, or try a fuller address." }
}

async function lookupNominatim(q, fetchImpl) {
  try {
    const url = new URL(NOMINATIM)
    url.searchParams.set('format', 'jsonv2')
    url.searchParams.set('q', q)
    url.searchParams.set('limit', '1')
    url.searchParams.set('addressdetails', '1')
    const res = await fetchImpl(url, {
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'en',
        'User-Agent': 'ShiftwaveFinder/1.0 (https://gordonshiftwave.github.io/TryShiftwave/)',
      },
    })
    if (!res.ok) return null
    const rows = await res.json()
    const hit = Array.isArray(rows) ? rows[0] : null
    if (!hit) return null
    const lat = Number(hit.lat)
    const lng = Number(hit.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
    return { lat, lng, label: shorten(hit.display_name) || q }
  } catch {
    return null
  }
}

async function lookupPhoton(q, fetchImpl) {
  try {
    const url = new URL(PHOTON)
    url.searchParams.set('q', q)
    url.searchParams.set('limit', '1')
    url.searchParams.set('lang', 'en')
    const res = await fetchImpl(url)
    if (!res.ok) return null
    const data = await res.json()
    const feature = data.features?.[0]
    const coords = feature?.geometry?.coordinates
    if (!coords || coords.length < 2) return null
    const lng = Number(coords[0])
    const lat = Number(coords[1])
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
    const props = feature.properties ?? {}
    const label = [props.name, props.city, props.state, props.country].filter(Boolean).join(', ')
    return { lat, lng, label: label || q }
  } catch {
    return null
  }
}

function shorten(name) {
  if (!name) return ''
  return String(name).split(',').slice(0, 3).join(',').trim()
}
