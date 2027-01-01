// Writes Ben's export of his DEV sheet's Format tab for every season (one CSV: Format's first
// four rows (category, glossary, sort, rounding), then the header, a Season column before
// Format's own, then the players) into data/cached-data.json as dailycat-<YY> keys, or with
// --playoffs his playoff sheet's as dailycat-playoffs-<YY>, cached exactly as a season pulled
// through the sheet (backfill-seasons.js toCache). The seasons are all the file's: a column
// it leaves blank in every season is left out.
// The export has every player; the site keeps those with these minutes (else it outgrows
// GitHub Pages' size limit), but for the regular season still being played, the file's last,
// which keeps everyone, as the daily pull does.
//   node scripts/import-format-csv.js <csv> [--playoffs]
const fs = require('fs')
const path = require('path')
const Papa = require('papaparse')
const { toCache } = require('./backfill-seasons')

const CACHE_FILE = path.join(__dirname, '..', 'data', 'cached-data.json')
const MIN_MP = 100
const MIN_PLAYOFF_MP = 50

const file = process.argv.slice(2).find(a => !a.startsWith('--'))
const playoffs = process.argv.includes('--playoffs')
if (!file) throw new Error('Usage: node scripts/import-format-csv.js <csv> [--playoffs]')
const table = Papa.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''), { skipEmptyLines: true }).data
const header = table[4]
if (header[0] !== 'Season') throw new Error(`${file}'s fifth row starts with ${header[0]}, not Season`)
const [player, mp] = ['Player', 'MP'].map(h => header.indexOf(h))
// A season he has no games of yet is one row saying so, with no minutes.
const rows = table.slice(5).filter(r => r[mp] !== '')
const kept = header.map((h, i) => i).filter(i => i && rows.some(r => r[i] !== '' && r[i] !== '-'))
const of = r => kept.map(i => r[i] || '')

const cache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'))
const seasons = [...new Set(rows.map(r => r[0]))].sort()
for (const season of seasons) {
  if (!/^(19|20)\d{2}-\d{2}$/.test(season)) throw new Error(`Bad season ${season}`)
  const least = playoffs ? MIN_PLAYOFF_MP : season === seasons[seasons.length - 1] ? 0 : MIN_MP
  const all = rows.filter(r => r[0] === season)
  // By name: a traded player's rows by team stay with his combined one.
  const names = new Set(all.filter(r => Number(r[mp]) >= least).map(r => r[player]))
  cache[`dailycat-${playoffs ? 'playoffs-' : ''}${season.split('-')[1]}`] = toCache({ values: [...table.slice(0, 5), ...all.filter(r => names.has(r[player]))].map(of) })
  console.log(`${season}: ${names.size} players`)
}
fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 0))
