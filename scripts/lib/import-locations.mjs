/** Turn the US and Intl sheet tabs, plus the current public list, into editor rows. */

function norm(name, city) {
  return `${name} ${city}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function clean(value) {
  const text = String(value ?? '').trim()
  if (!text || /^(n\/a|na|none|unknown|-)$/i.test(text)) return ''
  return text
}

function field(row, name) {
  return clean(row[name])
}

function demoText(row) {
  return String(row['Can we send people there to Demo?'] ?? '').trim()
}

function demoYes(row) {
  return demoText(row).toLowerCase() === 'yes'
}

function contactOf(row) {
  const contact = field(row, 'Contact')
  const phone = field(row, 'Phone')
  const email = contact.includes('@') ? contact : ''
  const phoneFromContact = !email && /\d/.test(contact) ? contact : ''
  return { email, phone: phone || phoneFromContact }
}

export function sheetClinic(row, sourceTab) {
  const name = field(row, 'Clinic')
  if (!name) return null
  const contact = contactOf(row)
  return {
    name,
    street: '',
    city: field(row, 'City'),
    state: field(row, 'State'),
    zip: field(row, 'Zipcode'),
    country: field(row, 'Country'),
    phone: contact.phone,
    email: contact.email,
    hours: field(row, 'Hours'),
    website: field(row, 'Website'),
    category: field(row, 'Category'),
    qualified: false,
    public_facing: false,
    demo_consent: demoYes(row),
    visit_model: 'none',
    lat: null,
    lng: null,
    notes: field(row, 'Notes'),
    contact_owner: field(row, 'Contact Owner'),
    reached_out: field(row, 'Reached out?'),
    onboarded: field(row, 'Onboarded'),
    membership: field(row, 'Membership?'),
    lead_source: field(row, 'Lead Source'),
    pro: field(row, 'PRO Y/N'),
    sheet_demo: demoText(row),
    source_tab: sourceTab,
  }
}

function fromPublic(place) {
  return {
    id: place.id,
    name: place.name,
    street: place.street || '',
    city: place.city || '',
    state: place.state || '',
    zip: place.zip || '',
    country: place.country || '',
    phone: place.phone || '',
    email: place.email || '',
    hours: place.hours || '',
    website: place.website || '',
    category: place.category || '',
    qualified: place.qualified === true,
    public_facing: place.public_facing === true,
    demo_consent: place.demo_consent === true,
    visit_model: place.visit_model || 'none',
    lat: numberOrNull(place.lat),
    lng: numberOrNull(place.lng),
    notes: '',
    contact_owner: '',
    reached_out: '',
    onboarded: '',
    membership: '',
    lead_source: '',
    pro: '',
    sheet_demo: '',
    source_tab: 'published-list',
  }
}

function numberOrNull(value) {
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function prefer(sheetValue, publicValue) {
  return sheetValue ? sheetValue : publicValue || ''
}

export function buildCatalog({ usa = [], intl = [], published = [] }) {
  const byPlace = new Map()
  for (const place of published) {
    if (!place?.name) continue
    byPlace.set(norm(place.name, place.city || ''), place)
  }
  const usedPublic = new Set()
  const locations = []
  const seenIds = new Set()

  function add(row) {
    let id = row.id
    if (!id) {
      const base = norm(row.name, row.city).replace(/ /g, '-') || 'place'
      id = base
      let n = 2
      while (seenIds.has(id)) {
        id = `${base}-${n}`
        n += 1
      }
    }
    seenIds.add(id)
    locations.push({ ...row, id })
  }

  for (const source of [
    ['Clinics - USA', usa],
    ['Clinics - Intl.', intl],
  ]) {
    for (const raw of source[1]) {
      const clinic = sheetClinic(raw, source[0])
      if (!clinic) continue
      const match = byPlace.get(norm(clinic.name, clinic.city))
      if (match) {
        usedPublic.add(match.id)
        add({
          ...clinic,
          id: match.id,
          street: prefer(clinic.street, match.street),
          state: prefer(clinic.state, match.state),
          zip: prefer(clinic.zip, match.zip),
          country: prefer(clinic.country, match.country),
          phone: prefer(clinic.phone, match.phone),
          email: prefer(clinic.email, match.email),
          hours: prefer(clinic.hours, match.hours),
          website: prefer(clinic.website, match.website),
          category: prefer(clinic.category, match.category),
          qualified: match.qualified === true,
          public_facing: match.public_facing === true,
          demo_consent: match.demo_consent === true,
          visit_model: match.visit_model || 'none',
          lat: numberOrNull(match.lat),
          lng: numberOrNull(match.lng),
        })
      } else {
        add(clinic)
      }
    }
  }

  for (const place of published) {
    if (!place?.id || usedPublic.has(place.id)) continue
    add(fromPublic(place))
  }

  return locations
}

function sqlString(value) {
  if (value == null) return 'NULL'
  return `'${String(value).replaceAll("'", "''")}'`
}

function sqlNumber(value) {
  return value == null || value === '' ? 'NULL' : String(Number(value))
}

export function toSeedSql(locations, editors) {
  const lines = ['DELETE FROM locations;']
  for (const row of locations) {
    lines.push(
      `INSERT INTO locations (
        id, name, street, city, state, zip, country, phone, email, hours, website, category, region,
        qualified, public_facing, demo_consent, visit_model, lat, lng, notes, contact_owner,
        reached_out, onboarded, membership, lead_source, pro, sheet_demo, source_tab, updated_at
      ) VALUES (
        ${sqlString(row.id)}, ${sqlString(row.name)}, ${sqlString(row.street || '')}, ${sqlString(row.city || '')},
        ${sqlString(row.state || '')}, ${sqlString(row.zip || '')}, ${sqlString(row.country || '')},
        ${sqlString(row.phone || '')}, ${sqlString(row.email || '')}, ${sqlString(row.hours || '')},
        ${sqlString(row.website || '')}, ${sqlString(row.category || '')}, ${sqlString(row.region || '')},
        ${row.qualified ? 1 : 0}, ${row.public_facing ? 1 : 0}, ${row.demo_consent ? 1 : 0},
        ${sqlString(row.visit_model || 'none')}, ${sqlNumber(row.lat)}, ${sqlNumber(row.lng)},
        ${sqlString(row.notes || '')}, ${sqlString(row.contact_owner || '')}, ${sqlString(row.reached_out || '')},
        ${sqlString(row.onboarded || '')}, ${sqlString(row.membership || '')}, ${sqlString(row.lead_source || '')},
        ${sqlString(row.pro || '')}, ${sqlString(row.sheet_demo || '')}, ${sqlString(row.source_tab || '')},
        ${sqlString(new Date().toISOString())}
      );`,
    )
  }
  for (const email of editors) {
    lines.push(
      `INSERT OR IGNORE INTO editors (email, created_at) VALUES (${sqlString(email)}, ${sqlString(new Date().toISOString())});`,
    )
  }
  return lines.join('\n')
}
