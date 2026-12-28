// Writes Ben's export of his DEV sheet's Format tab for every regular season (one CSV: a
// Season column, then Format's columns) into data/cached-data.json as dailycat-<YY> keys,
// cached exactly as a season pulled through the sheet (backfill-seasons.js toCache), so
// no past season needs a pull. The CSV lacks Format's first four rows (category, glossary,
// sort, rounding): they're read from the sheet, and each CSV row is read into the sheet's
// columns by name. The CSV can trail the sheet: a column Ben has renamed since keeps its old
// name there (RENAMED), and one he has dropped is left out. Ben's
// export has every player; the sheet pulls these seasons came from kept those with MIN_MP
// minutes, and so does this (else the site outgrows GitHub Pages' size limit).
// The export's last season is still being played, so it keeps everyone, as the daily pull does.
//   node scripts/import-format-csv.js <csv> [--sheet=<id>]
//
// --playoffs: his export of the playoff sheet's, which has the four rows, into
// dailycat-playoffs-<YY>. A column it leaves blank in every season is one he has dropped, so
// it goes; one blank in some (BPM and Load in ten early seasons) keeps the cache's there.
// Before 2000-01 the cache's come first:
// the export has pbpstats' totals, which miss games then (backfill-seasons.js).
//   node scripts/import-format-csv.js <csv> --playoffs
const fs = require('fs')
const path = require('path')
const Papa = require('papaparse')
const { google } = require('googleapis')
const { decompress } = require('compress-json')
const { toCache } = require('./backfill-seasons')

const DEV_SHEET = '1pAtEMUpYzhsaHt5uzHcEOO1BXsWSvdIs1BAbf5Tyruk'
const CACHE_FILE = path.join(__dirname, '..', 'data', 'cached-data.json')
const MIN_MP = 100
const MIN_PLAYOFF_MP = 50
const PLAYOFF_GAMES_FROM = '2000-01'
// Format's name for a column: the CSV's, where the export predates a rename.
const RENAMED = { 'Rim Impact': 'Rim Scoring Footprint' }

const playersOf = (cache, key) => {
  if (!cache[key]) return { header: [], rows: new Map() }
  const { values: [header, , ...rows] } = decompress(cache[key])
  return { header: header.filter(h => !h.startsWith('perc')), rows: new Map(rows.map(r => [r[0], Object.fromEntries(header.map((h, i) => [h, r[i]]))])) }
}
const has = v => v !== undefined && v !== '' && v !== '-'

const importPlayoffs = file => {
  const [category, glossary, sort, rounding, header, ...rows] = Papa.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''), { skipEmptyLines: true }).data
  if (header[0] !== 'Season') throw new Error(`${file}'s fifth row starts with ${header[0]}, not Season`)
  const kept = header.filter((h, i) => i && rows.some(r => has(r[i])))
  const cache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'))
  for (const season of new Set(rows.map(r => r[0]))) {
    if (!/^(19|20)\d{2}-\d{2}$/.test(season)) throw new Error(`Bad season ${season}`)
    const key = `dailycat-playoffs-${season.split('-')[1]}`
    const old = playersOf(cache, key)
    const now = new Map(rows.filter(r => r[0] === season).map(r => [r[1], Object.fromEntries(header.map((h, i) => [h, r[i]]))]))
    const names = [...new Set([...old.rows.keys(), ...[...now].filter(([, r]) => Number(r.MP) >= MIN_PLAYOFF_MP).map(([n]) => n)])]
    const filled = (from, h) => names.some(n => has((from.get(n) || {})[h]))
    const cols = kept.filter(h => filled(now, h) || filled(old.rows, h))
    const fromOld = new Set(cols.filter(h => !filled(now, h) || (season < PLAYOFF_GAMES_FROM && filled(old.rows, h))))
    const players = names.map(n => cols.map(h => {
      const [a, b] = fromOld.has(h) ? [old.rows, now] : [now, old.rows]
      return ((a.get(n) || b.get(n))[h]) || ''
    }))
    const of = row => cols.map(h => row[header.indexOf(h)] || '')
    cache[key] = toCache({ values: [...[category, glossary, sort, rounding].map(of), [...cols], ...players] })
    console.log(`${season}: ${players.length} players, ${cols.length - fromOld.size} columns from the export, ${fromOld.size} kept`)
  }
  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 0))
}

const main = async () => {
  const file = process.argv.slice(2).find(a => !a.startsWith('--'))
  if (!file) throw new Error('Usage: node scripts/import-format-csv.js <csv> [--sheet=<id> | --playoffs]')
  if (process.argv.includes('--playoffs')) return importPlayoffs(file)
  const sheetId = (process.argv.find(a => a.startsWith('--sheet=')) || '').slice('--sheet='.length) || DEV_SHEET
  const [header, ...rows] = Papa.parse(fs.readFileSync(file, 'utf8'), { skipEmptyLines: true }).data
  if (header[0] !== 'Season') throw new Error(`${file}'s first column is ${header[0]}, not Season`)

  const auth = new google.auth.GoogleAuth({ keyFile: path.join(__dirname, '..', 'privatekey.json'), scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'] })
  const sheets = google.sheets({ version: 'v4', auth: await auth.getClient() })
  const meta = (await sheets.spreadsheets.values.get({ spreadsheetId: sheetId, range: "'Format'!1:5" })).data.values
  const format = meta[4]
  const at = format.map(h => (header.includes(h) ? header.indexOf(h) : header.indexOf(RENAMED[h])))
  const missing = format.filter((h, i) => at[i] < 1)
  if (missing.length) throw new Error(`${file} has no column for Format's ${missing.join(', ')}`)
  const dropped = header.slice(1).filter(h => !format.includes(h) && !Object.values(RENAMED).includes(h))
  if (dropped.length) console.log(`Not in Format now, left out: ${dropped.join(', ')}`)

  const bySeason = new Map()
  for (const r of rows) (bySeason.get(r[0]) || bySeason.set(r[0], []).get(r[0])).push(at.map(i => r[i]))
  const cache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'))
  const latest = [...bySeason.keys()].sort().pop()
  for (const [season, all] of bySeason) {
    const least = season === latest ? 0 : MIN_MP
    const kept = new Set(all.filter(r => Number(r[format.indexOf('MP')]) >= least).map(r => r[format.indexOf('Player')]))
    const players = all.filter(r => kept.has(r[format.indexOf('Player')]))
    if (!/^(19|20)\d{2}-\d{2}$/.test(season)) throw new Error(`Bad season ${season}`)
    // toCache changes the rows it's given, so each season gets its own copy of the four.
    cache[`dailycat-${season.split('-')[1]}`] = toCache({ values: [...meta.slice(0, 4).map(r => [...r]), [...format], ...players] })
    console.log(`${season}: ${kept.size} players`)
  }
  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 0))
}

main().catch(err => {
  console.error(err.message)
  process.exit(1)
})
