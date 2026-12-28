// Writes Ben's LIFT over spans of seasons into data/lift-spans.json: the model run on the
// whole span, so not his seasons' LIFTs averaged. The export has a row per player and season
// (Player ID is NBA.com's; Year the season's end), with n_yr_…, …_Off and …_Def: his LIFT over
// the n calendar years ending that season, blank where he wasn't in the first of them.
//   node scripts/import-lift-spans.js <playoffs|regular> <csv>
// Kept as { type: { nbaId: { year: [[LIFT, Off, Def] or null, for n = 2, 3, …] } } }.
const fs = require('fs')
const path = require('path')
const Papa = require('papaparse')

const OUT = path.join(__dirname, '..', 'data', 'lift-spans.json')
const [type, file] = process.argv.slice(2)
if (!['playoffs', 'regular'].includes(type) || !file) throw new Error('Usage: node scripts/import-lift-spans.js <playoffs|regular> <csv>')

const [header, ...rows] = Papa.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''), { skipEmptyLines: true }).data
const spans = header.filter(h => /^\d+_yr_[A-Z]+$/.test(h) && !h.startsWith('1_')).sort((a, b) => parseInt(a) - parseInt(b))
const [id, year] = ['Player ID', 'Year'].map(h => header.indexOf(h))
if (id < 0 || year < 0 || !spans.length || spans.some((h, i) => parseInt(h) !== i + 2)) throw new Error(`${file} isn't an n-year LIFT export`)
const at = spans.map(h => [h, `${h}_Off`, `${h}_Def`].map(c => header.indexOf(c)))
const players = {}
for (const r of rows) {
  const vals = at.map(cols => (r[cols[0]] === '' ? null : cols.map(i => Math.round(Number(r[i]) * 100) / 100)))
  while (vals.length && !vals[vals.length - 1]) vals.pop()
  if (vals.length) (players[r[id]] = players[r[id]] || {})[r[year]] = vals
}
const all = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {}
fs.writeFileSync(OUT, JSON.stringify({ ...all, [type]: players }))
console.log(`${type}: ${Object.keys(players).length} players`)
