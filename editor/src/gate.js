/** Same public rule as the finder. Missing flags and a missing visit type do not list. */

const VISIT = new Set(['walk_in', 'appointment', 'none'])

export function truthy(value) {
  return value === true || value === 1
}

export function validCoords(row) {
  const lat = typeof row.lat === 'number' ? row.lat : Number(row.lat)
  const lng = typeof row.lng === 'number' ? row.lng : Number(row.lng)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false
  if (lat === 0 && lng === 0) return false
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false
  return true
}

export function isPublicRow(row) {
  return (
    Boolean(row.name && String(row.name).trim()) &&
    truthy(row.qualified) &&
    truthy(row.public_facing) &&
    truthy(row.demo_consent) &&
    (row.visit_model === 'walk_in' || row.visit_model === 'appointment') &&
    validCoords(row)
  )
}

/** What still keeps this place off the map. Order is stable for tests and the form. */
export function missingForMap(row) {
  const needs = []
  if (!row.name || !String(row.name).trim()) needs.push('a name')
  if (row.visit_model !== 'walk_in' && row.visit_model !== 'appointment') needs.push('a visit type')
  if (!validCoords(row)) needs.push('coordinates')
  if (!truthy(row.qualified)) needs.push('qualified')
  if (!truthy(row.public_facing)) needs.push('public facing')
  if (!truthy(row.demo_consent)) needs.push('demo consent')
  return needs
}

export function mapLabel(row) {
  if (isPublicRow(row)) return 'On the map'
  const needs = missingForMap(row)
  if (needs.length === 1 && needs[0] === 'public facing') return 'Hidden'
  return 'Not on the map yet'
}

/** Public feed shape. Internal notes and sheet bookkeeping stay out. */
export function toPublicRecord(row) {
  const lat = Number(row.lat)
  const lng = Number(row.lng)
  return {
    id: row.id,
    name: String(row.name).trim(),
    street: row.street || '',
    city: row.city || '',
    state: row.state || '',
    zip: row.zip || '',
    country: row.country || '',
    lat,
    lng,
    phone: row.phone || '',
    email: row.email || '',
    hours: row.hours || '',
    website: row.website || '',
    category: row.category || '',
    region: row.region || '',
    qualified: truthy(row.qualified),
    public_facing: truthy(row.public_facing),
    demo_consent: truthy(row.demo_consent),
    walk_in_ok: row.visit_model === 'walk_in',
    visit_model: row.visit_model,
  }
}

function text(value, max) {
  const out = String(value ?? '').trim()
  return out.slice(0, max)
}

function optionalCoord(value) {
  if (value == null || value === '') return null
  const n = typeof value === 'number' ? value : Number(String(value).trim())
  if (!Number.isFinite(n)) return { error: 'Coordinates need to be numbers.' }
  return n
}

export function readLocationInput(body) {
  if (!body || typeof body !== 'object') return { error: 'That form was empty.' }
  const name = text(body.name, 200)
  if (!name) return { error: 'Add a name.' }
  const visit = text(body.visit_model, 40).toLowerCase().replace(/[\s-]+/g, '_')
  const visitModel = visit === 'walkin' ? 'walk_in' : visit
  if (!VISIT.has(visitModel)) {
    return { error: 'Pick walk-in, by appointment, or not listed.' }
  }
  const lat = optionalCoord(body.lat)
  const lng = optionalCoord(body.lng)
  if (lat && typeof lat === 'object') return lat
  if (lng && typeof lng === 'object') return lng
  if ((lat == null) !== (lng == null)) {
    return { error: 'Enter both coordinates, or leave both blank.' }
  }
  if (lat != null && (lat < -90 || lat > 90 || lng < -180 || lng > 180)) {
    return { error: 'Those coordinates are out of range.' }
  }
  if (lat === 0 && lng === 0) {
    return { error: '0, 0 is not a real place. Look the address up, or paste the real coordinates.' }
  }
  return {
    value: {
      name,
      street: text(body.street, 200),
      city: text(body.city, 120),
      state: text(body.state, 80),
      zip: text(body.zip, 20),
      country: text(body.country, 80),
      phone: text(body.phone, 40),
      email: text(body.email, 200),
      hours: text(body.hours, 400),
      website: text(body.website, 400),
      category: text(body.category, 120),
      region: text(body.region, 80),
      qualified: Boolean(body.qualified),
      public_facing: Boolean(body.public_facing),
      demo_consent: Boolean(body.demo_consent),
      visit_model: visitModel,
      lat,
      lng,
      notes: text(body.notes, 4000),
      contact_owner: text(body.contact_owner, 120),
      reached_out: text(body.reached_out, 40),
      onboarded: text(body.onboarded, 40),
      membership: text(body.membership, 80),
      lead_source: text(body.lead_source, 120),
      pro: text(body.pro, 40),
    },
  }
}

export function readEmail(value) {
  const email = String(value ?? '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Enter a full email address.' }
  return { email }
}
