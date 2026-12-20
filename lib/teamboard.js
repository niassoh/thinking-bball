// The Team board: every team's season from the team sheet's Format tab (sheets-teamcat.js
// caches it as teamcat-<yy>), in the Leaderboard's shape: the stats once (`labels`, each
// one's rules in `stats`), grouped by the sheet's own Category row, and each team's values
// (`v`) and percentiles among the 30 (`p`) in that order, and the average of the 30 as
// `league` (the sheet has no league row). A column with no value for any team (the
// sheet's "last month" ones in a past season) is left out.
const fs = require('fs')
const path = require('path')
const { decompress } = require('compress-json')
const { loadCache, num } = require('./players')
const { percentileOf } = require('./percentile')
const { TEAMS } = require('./teams')

// Which way a stat helps: DRTG, Losses, a defense's Opp columns, the points a play it
// allows (Def PnR PPC, Def Half-Court PPP) and MESH Def are better low; pace (not win pace)
// and shares of play are styles.
const lowerBetter = l => /DRTG|Losses|^Opp |^Def .*PP[CP]$|^MESH Def/.test(l)
const neutral = l => !lowerBetter(l) && /^[OD]?Pace$|[Ss]hare|^Off after|^Def after/.test(l)
const decimalsOf = values => Math.max(0, ...values.filter(v => v !== '' && v !== undefined).map(v => (String(v).split('.')[1] || '').length))
const groupId = name => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

// A name the sheet gives twice (Trans share, under Offense and Defense) takes its
// category's first three letters the second time (Def Trans share, as Ben names the
// defensive play types).
const uniqueNames = (header, category) => header.map((h, i) => (header.indexOf(h) < i && category[i] ? `${category[i].slice(0, 3)} ${h}` : h))

// The board from the sheet's values (`sheet.values`: the header, the Category row, then a
// row a team), its glossary and its Rounding row (decimals, where Ben gives them).
const boardOf = (sheet, season) => {
  const [header, category, ...rows] = sheet.values
  const names = uniqueNames(header, category)
  const teams = rows.filter(r => TEAMS[r[0]])
  // The stats: every column after Tm up to the sheet's appended perc* copies, with a value.
  const cols = header.map((h, i) => [h, i]).filter(([h, i]) => i > 0 && h && !h.startsWith('perc') && teams.some(r => num(r[i]) !== null))
  const labels = cols.map(([, i]) => names[i])
  const round = sheet.rounding || {}
  const stats = Object.fromEntries(cols.map(([h, i]) => [names[i], {
    dec: round[h] ? +round[h] : decimalsOf(teams.map(r => r[i])),
    lowerBetter: lowerBetter(names[i]),
    neutral: neutral(names[i]),
    desc: (sheet.glossy && sheet.glossy[h]) || null
  }]))
  const groups = []
  for (const [, i] of cols) {
    const name = category[i] || 'Overview'
    const g = groups.find(x => x.name === name) || groups[groups.push({ id: groupId(name), name, stats: [] }) - 1]
    g.stats.push(names[i])
  }
  const values = teams.map(r => cols.map(([, i]) => num(r[i])))
  // ponytail: a plain mean of the 30, not weighted by possessions.
  const mean = k => { const xs = values.map(v => v[k]).filter(x => x !== null); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null }
  return {
    season,
    groups,
    labels,
    stats,
    league: Object.fromEntries(labels.map((l, k) => [l, mean(k)])),
    teams: teams.map((r, t) => ({
      team: r[0],
      name: TEAMS[r[0]].name,
      v: values[t],
      p: labels.map((l, k) => percentileOf(values[t][k], values.map(v => v[k]), stats[l].lowerBetter))
    }))
  }
}

// 2013-14 on, where the bucket's play types and opponents' open shots start: past seasons
// were read from a copy of the team sheet (audit #222, #223).
const SEASONS = Array.from({ length: 14 }, (_, i) => `${2013 + i}-${String(14 + i).padStart(2, '0')}`)
// With the season's playoff runs (`playoffs`, by team; scripts/team-playoffs.js), null
// before its playoffs start.
const PLAYOFFS = path.join(__dirname, '..', 'data', 'team-playoffs.json')
const teamboard = (season = SEASONS[SEASONS.length - 1]) => {
  const raw = loadCache()[`teamcat-${season.slice(5)}`]
  if (!raw) return null
  const runs = fs.existsSync(PLAYOFFS) ? JSON.parse(fs.readFileSync(PLAYOFFS, 'utf8')).seasons : {}
  return { ...boardOf(decompress(raw), season), playoffs: runs[season] || null }
}

module.exports = { teamboard, boardOf, SEASONS }
