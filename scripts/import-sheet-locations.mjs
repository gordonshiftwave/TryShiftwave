import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { buildCatalog, toSeedSql } from './lib/import-locations.mjs'

const args = process.argv.slice(2)

function flag(name) {
  const index = args.indexOf(name)
  return index === -1 ? '' : args[index + 1] || ''
}

const usaPath = flag('--usa')
const intlPath = flag('--intl')
const publicPath = flag('--public') || 'public/locations.json'
const outPath = flag('--out')
const apply = args.includes('--apply')
const editors = []
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--editor' && args[i + 1]) editors.push(args[i + 1].trim().toLowerCase())
}

if (!usaPath || !intlPath) {
  console.error('Usage: node scripts/import-sheet-locations.mjs --usa clinics-usa.csv --intl clinics-intl.csv [--public public/locations.json] [--editor you@example.com] [--out seed.sql] [--apply]')
  process.exit(1)
}

const publishedFile = JSON.parse(readFileSync(publicPath, 'utf8'))
const published = Array.isArray(publishedFile) ? publishedFile : publishedFile.locations
const locations = buildCatalog({
  usa: parseCsv(readFileSync(usaPath, 'utf8')),
  intl: parseCsv(readFileSync(intlPath, 'utf8')),
  published,
})
const onMap = locations.filter(
  (row) =>
    row.qualified &&
    row.public_facing &&
    row.demo_consent &&
    (row.visit_model === 'walk_in' || row.visit_model === 'appointment') &&
    row.lat != null &&
    row.lng != null &&
    !(row.lat === 0 && row.lng === 0),
)
console.log(
  `Imported ${locations.length} places. ${onMap.length} already pass the public gate. ${locations.length - onMap.length} stay off the map until someone approves them.`,
)

const sql = toSeedSql(locations, editors)
if (outPath) writeFileSync(outPath, sql)
if (!apply) {
  if (!outPath) process.stdout.write(sql)
  process.exit(0)
}

const file = outPath || 'editor/.seed.sql'
if (!outPath) writeFileSync(file, sql)
const result = spawnSync(
  'npx',
  [
    'wrangler',
    'd1',
    'execute',
    'shiftwave-locations',
    '--local',
    '--config',
    'editor/wrangler.jsonc',
    '--persist-to',
    'editor/.wrangler/state',
    '--file',
    file,
  ],
  { stdio: 'inherit' },
)
process.exit(result.status ?? 1)

function parseCsv(text) {
  const rows = parseCsvRows(text.replace(/^\uFEFF/, ''))
  if (rows.length < 2) return []
  const headers = rows[0].map((header) => header.trim())
  return rows
    .slice(1)
    .filter((row) => row.some((cell) => cell.trim()))
    .map((row) => {
      const obj = {}
      headers.forEach((header, index) => {
        obj[header] = row[index] ?? ''
      })
      return obj
    })
}

function parseCsvRows(text) {
  const rows = []
  let row = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cur += '"'
          i++
        } else inQuotes = false
      } else cur += c
    } else if (c === '"') inQuotes = true
    else if (c === ',') {
      row.push(cur)
      cur = ''
    } else if (c === '\n') {
      row.push(cur)
      rows.push(row)
      row = []
      cur = ''
    } else if (c !== '\r') cur += c
  }
  if (cur.length > 0 || row.length > 0) {
    row.push(cur)
    rows.push(row)
  }
  return rows
}
