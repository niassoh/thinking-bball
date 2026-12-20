// Writes Ben's export of his DEV sheet's Format tab for every regular season (one CSV: a
// Season column, then Format's columns) into data/cached-data.json as dailycat-<YY> keys,
// cached exactly as a season pulled through the sheet (backfill-seasons.js toCache), so
// no past season needs a pull. The CSV lacks Format's first four rows (category, glossary,
// sort, rounding): they're read from the sheet, and each CSV row is read into the sheet's
// columns by name. The CSV can trail the sheet: a column Ben has renamed since keeps its old
// name there (RENAMED), and one he has dropped is left out. Ben's
// export has every player; the sheet pulls these seasons came from kept those with MIN_MP
// minutes, and so does this (else the site outgrows GitHub Pages' size limit).
//   node scripts/import-format-csv.js <csv> [--sheet=<id>]
const fs = require('fs')
const path = require('path')
const Papa = require('papaparse')
const { google } = require('googleapis')
const { toCache } = require('./backfill-seasons')

const DEV_SHEET = '1pAtEMUpYzhsaHt5uzHcEOO1BXsWSvdIs1BAbf5Tyruk'
const CACHE_FILE = path.join(__dirname, '..', 'data', 'cached-data.json')
const MIN_MP = 100
// Format's name for a column: the CSV's, where the export predates a rename.
const RENAMED = { 'Rim Impact': 'Rim Scoring Footprint' }

const main = async () => {
  const file = process.argv.slice(2).find(a => !a.startsWith('--'))
  if (!file) throw new Error('Usage: node scripts/import-format-csv.js <csv> [--sheet=<id>]')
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

  const mp = header.indexOf('MP')
  if (mp === -1) throw new Error(`${file} has no MP column`)
  const bySeason = new Map()
  for (const r of rows) if (Number(r[mp]) >= MIN_MP) (bySeason.get(r[0]) || bySeason.set(r[0], []).get(r[0])).push(at.map(i => r[i]))
  const cache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'))
  for (const [season, players] of bySeason) {
    if (!/^(19|20)\d{2}-\d{2}$/.test(season)) throw new Error(`Bad season ${season}`)
    // toCache changes the rows it's given, so each season gets its own copy of the four.
    cache[`dailycat-${season.split('-')[1]}`] = toCache({ values: [...meta.slice(0, 4).map(r => [...r]), [...format], ...players] })
    console.log(`${season}: ${players.length} players`)
  }
  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 0))
}

main().catch(err => {
  console.error(err.message)
  process.exit(1)
})
