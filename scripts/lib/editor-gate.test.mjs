import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { isPublicRow, mapLabel, readLocationInput, toPublicRecord } from '../../editor/src/gate.js'
import { buildCatalog } from './import-locations.mjs'

const ready = {
  id: 'example',
  name: 'Example',
  street: '1 Main',
  city: 'Austin',
  state: 'TX',
  zip: '78701',
  country: 'USA',
  lat: 30.27,
  lng: -97.74,
  phone: '5125551212',
  email: 'a@example.com',
  hours: 'Mon-Fri 9-5',
  website: '',
  category: 'Wellness',
  region: '',
  qualified: true,
  public_facing: true,
  demo_consent: true,
  visit_model: 'walk_in',
  notes: 'private buyer note',
  contact_owner: 'Pat',
}

describe('editor public gate', () => {
  it('lists only a fully approved place and leaves notes out of the public record', () => {
    assert.equal(isPublicRow(ready), true)
    assert.equal(mapLabel(ready), 'On the map')
    const pub = toPublicRecord(ready)
    assert.equal(pub.notes, undefined)
    assert.equal(pub.contact_owner, undefined)
    assert.equal(pub.walk_in_ok, true)
    assert.equal(isPublicRow({ ...ready, visit_model: 'none' }), false)
    assert.equal(isPublicRow({ ...ready, qualified: false }), false)
    assert.equal(isPublicRow({ ...ready, public_facing: false }), false)
    assert.equal(mapLabel({ ...ready, public_facing: false }), 'Hidden')
    assert.equal(isPublicRow({ ...ready, demo_consent: false }), false)
    assert.equal(isPublicRow({ ...ready, visit_model: 'appointment' }), true)
    assert.equal(isPublicRow({ ...ready, lat: 0, lng: 0 }), false)
    assert.equal(isPublicRow({ ...ready, lat: null, lng: null }), false)
  })

  it('does not turn a blank form into a walk-in listing', () => {
    const parsed = readLocationInput({ name: 'New place', visit_model: 'none' })
    assert.equal(parsed.value.qualified, false)
    assert.equal(parsed.value.public_facing, false)
    assert.equal(parsed.value.demo_consent, false)
    assert.equal(parsed.value.visit_model, 'none')
    assert.equal(parsed.value.lat, null)
    assert.equal(isPublicRow(parsed.value), false)
    assert.equal(readLocationInput({ name: '  ' }).error, 'Add a name.')
    assert.match(readLocationInput({ name: 'A', visit_model: 'walk_in', lat: 0, lng: 0 }).error, /0, 0/)
  })
})

describe('sheet import', () => {
  it('keeps every clinic, copies coordinates for places already on the map, and does not approve the rest', () => {
    const usa = [
      { Category: 'Arizona', Clinic: '', City: '' },
      {
        Category: 'Wellness',
        Clinic: 'Example Clinic',
        City: 'Austin',
        State: 'Texas',
        Zipcode: '78701',
        Country: 'USA',
        Contact: 'a@example.com',
        Phone: '',
        Hours: '',
        'Can we send people there to Demo?': 'YES',
        Notes: 'call next week',
      },
      {
        Category: 'Spa',
        Clinic: 'Not Yet',
        City: 'Dallas',
        State: 'Texas',
        Country: 'USA',
        'Can we send people there to Demo?': 'NO',
        Notes: 'hold',
      },
    ]
    const intl = [
      { Category: 'Canada', Clinic: '' },
      {
        Category: 'Performance',
        Clinic: 'Formation',
        City: 'Dubai',
        State: 'N/A',
        Country: 'UAE',
        Contact: '971 58 598 8626',
        'Can we send people there to Demo?': 'YES',
      },
    ]
    const published = [
      {
        id: 'example-clinic-austin',
        name: 'Example Clinic',
        city: 'Austin',
        state: 'TX',
        zip: '78701',
        lat: 30.27,
        lng: -97.74,
        phone: '(512) 555-1212',
        hours: 'Mon-Fri 9am-5pm',
        qualified: true,
        public_facing: true,
        demo_consent: true,
        visit_model: 'walk_in',
        notes: 'do not publish this',
      },
      {
        id: 'only-on-the-map',
        name: 'Only On The Map',
        city: 'Sierra Madre',
        state: 'CA',
        lat: 34.16,
        lng: -118.05,
        qualified: true,
        public_facing: true,
        demo_consent: true,
        visit_model: 'appointment',
      },
    ]
    const rows = buildCatalog({ usa, intl, published })
    assert.equal(rows.length, 4)
    const example = rows.find((row) => row.name === 'Example Clinic')
    assert.equal(example.id, 'example-clinic-austin')
    assert.equal(example.lat, 30.27)
    assert.equal(example.hours, 'Mon-Fri 9am-5pm')
    assert.equal(example.phone, '(512) 555-1212')
    assert.equal(example.qualified, true)
    assert.equal(example.notes, 'call next week')
    const held = rows.find((row) => row.name === 'Not Yet')
    assert.equal(held.qualified, false)
    assert.equal(held.visit_model, 'none')
    assert.equal(held.lat, null)
    assert.equal(held.notes, 'hold')
    const dubai = rows.find((row) => row.name === 'Formation')
    assert.equal(dubai.state, '')
    assert.equal(dubai.phone, '971 58 598 8626')
    assert.equal(dubai.demo_consent, true)
    assert.equal(dubai.qualified, false)
    const kept = rows.find((row) => row.id === 'only-on-the-map')
    assert.equal(kept.visit_model, 'appointment')
    assert.equal(kept.source_tab, 'published-list')
  })
})
