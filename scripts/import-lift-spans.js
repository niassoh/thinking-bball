// Writes Ben's playoff LIFT over spans of seasons into data/lift-spans.json: the model run on the
// whole span, so not his seasons' LIFTs averaged. The export has a row per player and span:
// pid is NBA.com's, end_year the span's last season, years its length in calendar years (only
// spans he played in the first and last of), then the span's LIFT, offense and defense. His regular-season LIFT
// there covers playoff players' spans only, so it isn't read.
//   node scripts/import-lift-spans.js <csv>
// Kept as { playoffs: { nbaId: { year: [[LIFT, Off, Def] or null, for n = 2, 3, …] } } }.
const fs = require('fs')
const path = require('path')
const Papa = require('papaparse')

const OUT = path.join(__dirname, '..', 'data', 'lift-spans.json')
const COLUMNS = ['Playoff_LIFT', 'Playoff_O_total', 'Playoff_D_total']
const file = process.argv[2]
if (!file) throw new Error('Usage: node scripts/import-lift-spans.js <csv>')

const { data, meta } = Papa.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''), { header: true, skipEmptyLines: true })
const missing = ['pid', 'end_year', 'years', ...COLUMNS].filter(h => !meta.fields.includes(h))
if (missing.length) throw new Error(`${file} has no ${missing.join(', ')}: it isn't a LIFT runs export`)
const players = {}
for (const r of data) {
  const n = Number(r.years)
  if (n < 2) continue
  const spans = ((players[r.pid] = players[r.pid] || {})[r.end_year] = players[r.pid][r.end_year] || [])
  while (spans.length < n - 1) spans.push(null)
  spans[n - 2] = COLUMNS.map(c => Math.round(Number(r[c]) * 100) / 100)
}
fs.writeFileSync(OUT, JSON.stringify({ playoffs: players }))
console.log(`${Object.keys(players).length} players`)
