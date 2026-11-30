import { isPublicRow, mapLabel, missingForMap, readEmail, readLocationInput, toPublicRecord } from './gate.js'
import { lookupAddress } from './geocode.js'

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url)
    try {
      if (url.pathname === '/locations.json') return publicFeed(request, env)
      if (url.pathname.startsWith('/api/')) return editorApi(request, env, ctx)
      if (url.pathname === '/' || url.pathname === '/admin' || url.pathname === '/admin/') {
        const asset = new URL(request.url)
        asset.pathname = '/index.html'
        return env.ASSETS.fetch(new Request(asset, request))
      }
      return env.ASSETS.fetch(request)
    } catch (err) {
      console.error(JSON.stringify({ message: 'editor request failed', path: url.pathname, error: String(err) }))
      return json({ error: 'Something went wrong. Try again in a moment.' }, 500)
    }
  },
}

async function publicFeed(request, env) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders() })
  if (request.method !== 'GET') return json({ error: 'Not found.' }, 404, corsHeaders())
  const listed = await env.DB.prepare(
    `SELECT * FROM locations ORDER BY name COLLATE NOCASE`,
  ).all()
  const locations = (listed.results ?? []).map(fromDb).filter(isPublicRow).map(toPublicRecord)
  const body = {
    source: 'shiftwave-editor',
    updated: new Date().toISOString(),
    count: locations.length,
    locations,
  }
  return json(body, 200, {
    ...corsHeaders(),
    'Cache-Control': 'no-store',
  })
}

async function editorApi(request, env, ctx) {
  const email = await editorEmail(request, env, ctx)
  if (!email) {
    return json({ error: 'Sign in to edit places. The public map does not need a sign-in.' }, 401)
  }
  const allowed = await env.DB.prepare('SELECT email FROM editors WHERE email = ?').bind(email).first()
  if (!allowed) {
    return json({ error: 'This email is not an editor. Ask Gordon or Candice to add you.' }, 403)
  }

  const url = new URL(request.url)
  const path = url.pathname.replace(/\/+$/, '')

  if (path === '/api/me' && request.method === 'GET') return json({ email })

  if (path === '/api/editors' && request.method === 'GET') {
    const rows = await env.DB.prepare('SELECT email, created_at FROM editors ORDER BY email').all()
    return json({ editors: rows.results ?? [] })
  }
  if (path === '/api/editors' && request.method === 'POST') {
    const body = await readBody(request)
    const parsed = readEmail(body?.email)
    if (parsed.error) return json({ error: parsed.error }, 400)
    const now = new Date().toISOString()
    await env.DB.prepare('INSERT OR IGNORE INTO editors (email, created_at) VALUES (?, ?)').bind(parsed.email, now).run()
    return json({ email: parsed.email })
  }
  if (path === '/api/editors' && request.method === 'DELETE') {
    const parsed = readEmail(url.searchParams.get('email'))
    if (parsed.error) return json({ error: parsed.error }, 400)
    const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM editors').first()
    if ((count?.n ?? 0) <= 1) return json({ error: 'Keep at least one editor.' }, 400)
    await env.DB.prepare('DELETE FROM editors WHERE email = ?').bind(parsed.email).run()
    return json({ ok: true })
  }

  if (path === '/api/geocode' && request.method === 'POST') {
    const body = await readBody(request)
    const found = await lookupAddress(body ?? {})
    if (found.error) return json({ error: found.error }, 404)
    return json(found.place)
  }

  if (path === '/api/locations' && request.method === 'GET') {
    const rows = await env.DB.prepare('SELECT * FROM locations ORDER BY name COLLATE NOCASE').all()
    return json({ locations: (rows.results ?? []).map(present) })
  }
  if (path === '/api/locations' && request.method === 'POST') {
    const body = await readBody(request)
    const parsed = readLocationInput(body)
    if (parsed.error) return json({ error: parsed.error }, 400)
    const id = crypto.randomUUID()
    await writeLocation(env, id, parsed.value, body?.sheet_demo, body?.source_tab)
    const saved = await env.DB.prepare('SELECT * FROM locations WHERE id = ?').bind(id).first()
    return json({ location: present(saved) }, 201)
  }

  const one = path.match(/^\/api\/locations\/([^/]+)$/)
  if (one && request.method === 'GET') {
    const row = await env.DB.prepare('SELECT * FROM locations WHERE id = ?').bind(decodeURIComponent(one[1])).first()
    if (!row) return json({ error: 'That place is not in the list.' }, 404)
    return json({ location: present(row) })
  }
  if (one && request.method === 'PUT') {
    const id = decodeURIComponent(one[1])
    const existing = await env.DB.prepare('SELECT * FROM locations WHERE id = ?').bind(id).first()
    if (!existing) return json({ error: 'That place is not in the list.' }, 404)
    const body = await readBody(request)
    const parsed = readLocationInput(body)
    if (parsed.error) return json({ error: parsed.error }, 400)
    await writeLocation(env, id, parsed.value, existing.sheet_demo, existing.source_tab)
    const saved = await env.DB.prepare('SELECT * FROM locations WHERE id = ?').bind(id).first()
    return json({ location: present(saved) })
  }
  if (one && request.method === 'DELETE') {
    const id = decodeURIComponent(one[1])
    await env.DB.prepare('DELETE FROM locations WHERE id = ?').bind(id).run()
    return json({ ok: true })
  }

  const action = path.match(/^\/api\/locations\/([^/]+)\/(approve|hide|show)$/)
  if (action && request.method === 'POST') {
    const id = decodeURIComponent(action[1])
    const row = await env.DB.prepare('SELECT * FROM locations WHERE id = ?').bind(id).first()
    if (!row) return json({ error: 'That place is not in the list.' }, 404)
    const place = fromDb(row)
    if (action[2] === 'hide') {
      await env.DB.prepare(`UPDATE locations SET public_facing = 0, updated_at = ? WHERE id = ?`)
        .bind(new Date().toISOString(), id)
        .run()
    } else if (action[2] === 'show') {
      await env.DB.prepare(`UPDATE locations SET public_facing = 1, updated_at = ? WHERE id = ?`)
        .bind(new Date().toISOString(), id)
        .run()
    } else {
      const ready = { ...place, qualified: true, public_facing: true, demo_consent: true }
      const needs = missingForMap(ready)
      if (needs.length) {
        return json(
          { error: `This place is not ready for the map. It still needs ${joinNeeds(needs)}.` },
          400,
        )
      }
      await env.DB.prepare(
        `UPDATE locations SET qualified = 1, public_facing = 1, demo_consent = 1, updated_at = ? WHERE id = ?`,
      )
        .bind(new Date().toISOString(), id)
        .run()
    }
    const saved = await env.DB.prepare('SELECT * FROM locations WHERE id = ?').bind(id).first()
    return json({ location: present(saved) })
  }

  return json({ error: 'Not found.' }, 404)
}

function joinNeeds(needs) {
  if (needs.length === 1) return needs[0]
  return `${needs.slice(0, -1).join(', ')} and ${needs.at(-1)}`
}

async function writeLocation(env, id, value, sheetDemo, sourceTab) {
  const now = new Date().toISOString()
  const flags = [value.qualified, value.public_facing, value.demo_consent].map((flag) => (flag ? 1 : 0))
  await env.DB.prepare(
    `INSERT INTO locations (
      id, name, street, city, state, zip, country, phone, email, hours, website, category, region,
      qualified, public_facing, demo_consent, visit_model, lat, lng, notes, contact_owner,
      reached_out, onboarded, membership, lead_source, pro, sheet_demo, source_tab, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      street = excluded.street,
      city = excluded.city,
      state = excluded.state,
      zip = excluded.zip,
      country = excluded.country,
      phone = excluded.phone,
      email = excluded.email,
      hours = excluded.hours,
      website = excluded.website,
      category = excluded.category,
      region = excluded.region,
      qualified = excluded.qualified,
      public_facing = excluded.public_facing,
      demo_consent = excluded.demo_consent,
      visit_model = excluded.visit_model,
      lat = excluded.lat,
      lng = excluded.lng,
      notes = excluded.notes,
      contact_owner = excluded.contact_owner,
      reached_out = excluded.reached_out,
      onboarded = excluded.onboarded,
      membership = excluded.membership,
      lead_source = excluded.lead_source,
      pro = excluded.pro,
      updated_at = excluded.updated_at`,
  )
    .bind(
      id,
      value.name,
      value.street,
      value.city,
      value.state,
      value.zip,
      value.country,
      value.phone,
      value.email,
      value.hours,
      value.website,
      value.category,
      value.region,
      ...flags,
      value.visit_model,
      value.lat,
      value.lng,
      value.notes,
      value.contact_owner,
      value.reached_out,
      value.onboarded,
      value.membership,
      value.lead_source,
      value.pro,
      sheetDemo ?? '',
      sourceTab ?? '',
      now,
    )
    .run()
}

function fromDb(row) {
  return {
    ...row,
    qualified: row.qualified === 1,
    public_facing: row.public_facing === 1,
    demo_consent: row.demo_consent === 1,
    lat: row.lat == null ? null : Number(row.lat),
    lng: row.lng == null ? null : Number(row.lng),
  }
}

function present(row) {
  const place = fromDb(row)
  return { ...place, map_label: mapLabel(place), needs: missingForMap(place) }
}

async function editorEmail(request, env, ctx) {
  const host = new URL(request.url).hostname
  const local = host === '127.0.0.1' || host === 'localhost' || host === '[::1]'
  if (local && env.LOCAL_EDITOR_EMAIL) return String(env.LOCAL_EDITOR_EMAIL).trim().toLowerCase()
  if (!ctx.access) return ''
  try {
    const identity = await ctx.access.getIdentity()
    return String(identity?.email ?? '').trim().toLowerCase()
  } catch {
    return ''
  }
}

async function readBody(request) {
  try {
    return await request.json()
  } catch {
    return null
  }
}

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  }
}

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...extra },
  })
}
