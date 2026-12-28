// The Glossary page's document (thinking-bball-profile src/Glossary.jsx): each stat in Ben's
// categories (lib/stats.js TABS) with what it means (the sheet's note, the board's `desc`)
// and who's best at it, all read off the Leaderboard's own season documents so the two
// agree: this season's league average and the line into its top 10%, the best season on
// record, and the five best runs of 3, 5 and 7 seasons (the board's runs, lib/board.js eras
// there), each with the player's headshot (the in-house art where he has it). A season
// counts if its minutes are in the top half (the board's default MINUTES filter), a run if
// it has RUN_MP minutes a season (a rotation player's); for a shooting percentage its shots
// must be in the top half as well, so a 1-for-1 season isn't the record.
const { TABS } = require('./stats')
const { leaderboard, leaderboardSeasons, leagueAverages, headshotOf } = require('./profile')

// A run's shooting percentages count by shots, its other stats by minutes, as on the site
// (src/lib/span.js SHOT_VOLUME; the two must agree).
const SHOT_VOLUME = {
  'Rim FG%': 'Rim FGA',
  'Midrange FG%': 'Midrange FGA',
  'FT%': 'FTA / 75',
  'Drives TS%': 'Drives / 36',
  'Wide Open 3%': 'Wide Open 3s/36',
  'Pullup 3%': 'Pullup 3s/36',
  'C&S 3%': 'C&S 3s/36',
  'rTS%': 'Pts / 75',
  'Def FGA Diff%': 'Def FGA <6ft /36'
}
const PEAKS = [3, 5, 7]
const TOP = 0.5
const RUN_MP = 1000
const LIST = 5

const quantile = (values, q) => {
  const s = values.filter(v => v !== null).sort((a, b) => a - b)
  if (!s.length) return null
  const i = (s.length - 1) * q
  const k = Math.floor(i)
  return k + 1 < s.length ? s[k] + (s[k + 1] - s[k]) * (i - k) : s[k]
}
const topHalf = (rows, key = 'mp') => {
  const line = quantile(rows.map(r => r[key]), 1 - TOP)
  return rows.filter(r => r[key] >= line)
}
const r4 = x => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 1e4) / 1e4)
const person = r => {
  const h = headshotOf(r.slug)
  return { slug: r.slug, name: r.name, ...(r.season ? { season: r.season } : { from: r.from, to: r.to }), v: r4(r.v), headshot: h.source, headshotVersion: h.version }
}

const glossaryDoc = () => {
  const docs = leaderboardSeasons().map(s => leaderboard(s))
  const now = docs[docs.length - 1]
  const lg = leagueAverages(now.season)
  const stats = {}
  for (const [, , rows] of TABS) {
    for (const [label] of rows) {
      const meta = now.stats[label]
      if (!meta) continue
      const sign = meta.lowerBetter ? -1 : 1
      const judged = !meta.neutral
      const shooting = SHOT_VOLUME[label]
      const counts = rs => (shooting ? topHalf(topHalf(rs), 'shots') : topHalf(rs))
      const countsRun = (rs, n) => {
        const playing = rs.filter(r => r.mp >= RUN_MP * n)
        return shooting ? topHalf(playing, 'shots') : playing
      }
      // Each season's players with a value and minutes.
      const bySeason = docs.map(d => {
        const k = d.labels.indexOf(label)
        const kv = shooting ? d.labels.indexOf(shooting) : -1
        return k === -1 ? [] : d.players.filter(p => p.mp && p.v[k] !== null).map(p => {
          const vol = kv === -1 ? 1 : p.v[kv]
          return { slug: p.slug, name: p.name, season: d.season, mp: p.mp, v: p.v[k], vol, shots: (vol || 0) * p.mp }
        })
      })
      const pool = counts(bySeason[bySeason.length - 1])
      const record = bySeason.flatMap(counts).sort((a, b) => sign * (b.v - a.v))[0]
      // Every player's runs of n of his seasons in a row (on the board: a season he missed is
      // skipped, as there), each his weighted mean (CORP added up, `sum`); then each player's best, the top LIST.
      const careers = new Map()
      for (const rs of bySeason) for (const r of rs) careers.set(r.slug, [...(careers.get(r.slug) || []), r])
      const best = n => {
        const runs = []
        for (const c of careers.values()) {
          for (let i = 0; i + n <= c.length; i++) {
            const run = c.slice(i, i + n)
            let sum = 0
            let weight = 0
            for (const r of run) {
              if (!r.vol) continue
              sum += r.v * r.mp * r.vol
              weight += r.mp * r.vol
            }
            if (weight) runs.push({ slug: run[0].slug, name: run[n - 1].name, from: run[0].season, to: run[n - 1].season, mp: run.reduce((a, r) => a + r.mp, 0), shots: run.reduce((a, r) => a + r.shots, 0), v: meta.sum ? run.reduce((a, r) => a + r.v, 0) : sum / weight })
          }
        }
        const peaks = new Map()
        for (const r of countsRun(runs, n)) if (!peaks.has(r.slug) || sign * (r.v - peaks.get(r.slug).v) > 0) peaks.set(r.slug, r)
        return [...peaks.values()].sort((a, b) => sign * (b.v - a.v)).slice(0, LIST).map(person)
      }
      stats[label] = {
        desc: meta.desc,
        dec: meta.dec,
        relative: meta.relative,
        lowerBetter: meta.lowerBetter,
        neutral: meta.neutral,
        avg: r4(lg[label]),
        top10: judged ? r4(quantile(pool.map(r => r.v), meta.lowerBetter ? 0.1 : 0.9)) : null,
        record: judged && record ? person(record) : null,
        runs: judged ? Object.fromEntries(PEAKS.map(n => [n, best(n)])) : null
      }
    }
  }
  return {
    season: now.season,
    peaks: PEAKS,
    groups: TABS.map(([id, name, rows]) => ({ id, name, stats: rows.map(([l]) => l).filter(l => stats[l]) })),
    stats
  }
}

// The LIFT page's carryover chart (thinking-bball-profile src/components/Carryover.jsx):
// each player's value in one season against the next, for each CARRY stat, so the page can
// work out and show how much of it carries over (Ben's text claims .86 for LIFT). A pair is
// two seasons in a row, each with CARRY_MP minutes or more; the page filters from there.
// Pairs: [player (index into players), first season (index into seasons), its minutes, the
// next season's, then each stat's two values].
const CARRY = ['LIFT', 'Off LIFT', 'Def LIFT', 'BPM']
const CARRY_MP = 500
const r2 = x => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x * 100) / 100 : null)

const carryoverDoc = () => {
  const docs = leaderboardSeasons().map(s => leaderboard(s))
  const players = []
  const index = new Map()
  const pairs = []
  for (let i = 0; i + 1 < docs.length; i++) {
    const [a, b] = [docs[i], docs[i + 1]]
    const next = new Map(b.players.map(p => [p.slug, p]))
    for (const p of a.players) {
      const q = next.get(p.slug)
      if (!q || !(p.mp >= CARRY_MP && q.mp >= CARRY_MP)) continue
      const v = CARRY.flatMap(l => [r2(p.v[a.labels.indexOf(l)]), r2(q.v[b.labels.indexOf(l)])])
      if (v.every(x => x === null)) continue
      if (!index.has(p.slug)) {
        index.set(p.slug, players.length)
        players.push([p.slug, q.name])
      }
      pairs.push([index.get(p.slug), i, p.mp, q.mp, ...v])
    }
  }
  return { stats: CARRY, minMinutes: CARRY_MP, seasons: docs.map(d => d.season), players, pairs }
}

module.exports = { glossaryDoc, carryoverDoc }
