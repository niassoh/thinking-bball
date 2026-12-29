// Writes the profile site's API as static files, for hosting without a server
// (GitHub Pages; see docs/daily-pipeline-requirements.md):
//   <out>/api/profiles.json, teams.json
//   <out>/api/lineups-league-<season>.json  each season's lineup pool (the lineup pull's
//                                      and the history's: profiles show past seasons)
//   <out>/api/profile/<slug>.json      every player, plus old slug spellings
//   <out>/api/leaderboard/{index,<season>}.json  the Leaderboard page's seasons, and each one
//   <out>/api/teamboard/{index,<season>}.json  the Team board's seasons (and `units`, those with units), and every team's season in each (lib/teamboard.js)
//                                      and the same under playoffs/ for its playoff teams
//   <out>/api/teamunits/<season>.json  each team's most-played and best units (the team card)
//   <out>/api/units/<season>/<TEAM>.json  a team's units as counts (the Team board's units view)
//   <out>/api/playoffs/leaderboard/delta/<season>.json  playoffs minus regular season
//   <out>/api/footprint/<slug>.json    the Footprint tab's views, for a player who has them
//   <out>/api/lonestar/<slug>.json     the Lonestar tab's views, for a player who has them
//   <out>/api/shots/<slug>.json        his every regular-season shot by season, packed, for the
//                                      bio card's career view (lib/profile.js shotDotsOf)
//   <out>/api/distribution/<key>.json  each stat with data (key = statKey(label))
//   <out>/api/carryover.json           every player's LIFT and BPM one season against the
//                                      next (the LIFT page's chart, lib/glossary.js)
//   <out>/api/playoffs/{profile/<slug>.json, distribution/<key>.json, lineups-league-<season>.json, leaderboard/}
//                                      the same for playoffs mode (lib/profile.js types)
//   <out>/assets/players/{webp,nba,jersey/base}/<slug>-{100,400}.webp  the headshot sizes
//                                      the site uses (jersey/base: in his current jersey)
//   <out>/assets/players/cast/<nbaId>-{100,400}.webp  faces of teammates with no profile
//   <out>/assets/players/jersey/<slug>-{100,400}.webp  his other jerseys' sprites
// The JSON is the same document the Express routes in index.js return. <out>/api
// and <out>/assets/players are cleared first, so dropped players don't linger.
// Usage: npm run export:static -- --out ../thinking-bball-profile/public
const fs = require('fs')
const path = require('path')
const { teamboard, SEASONS: TEAMBOARD_SEASONS, UNIT_SEASONS } = require('../lib/teamboard')
const { teamUnitsDoc, unitsDoc, buildProfile, shotDotsOf, footprintDoc, lonestarDoc, leaderboard, leaderboardDelta, leaderboardRecent, leaderboardSeasons, playerIndex, teamList, distribution, lineupLeague, lineupSeasons, aliasSlugs } = require('../lib/profile')
const { glossaryDoc, carryoverDoc } = require('../lib/glossary')
const { ALL_STATS, statKey } = require('../lib/stats')

const ASSETS = path.join(__dirname, '..', 'assets', 'players')
const HEADSHOT_DIRS = ['webp', 'nba', 'cast', 'jersey/base', 'jersey']
const SIZES = [100, 400]

// A profile repeats its teammates (name, portrait, jersey) in every lineup of every season,
// a fifth of the site's size: the file holds each once (`people`), its lineups' `mates`
// and own `people` (by id) their places in it. The site puts them back (tbball src/lib/people.js).
const packPeople = doc => {
  const people = new Map()
  const place = who => {
    const key = JSON.stringify(who)
    if (!people.has(key)) people.set(key, people.size)
    return people.get(key)
  }
  const packed = JSON.parse(JSON.stringify(doc, (k, v) => {
    if (k === 'mates' && Array.isArray(v)) return v.map(place)
    return k === 'people' && v ? Object.fromEntries(Object.entries(v).map(([id, who]) => [id, place(who)])) : v
  }))
  return { ...packed, people: [...people.keys()].map(k => JSON.parse(k)) }
}

const exportStatic = out => {
  const api = path.join(out, 'api')
  const players = path.join(out, 'assets', 'players')
  fs.rmSync(api, { recursive: true, force: true })
  fs.rmSync(players, { recursive: true, force: true })
  fs.mkdirSync(api, { recursive: true })
  let bytes = 0
  const write = (file, doc) => {
    const text = JSON.stringify(doc)
    fs.writeFileSync(path.join(api, file), text)
    bytes += text.length
  }

  const index = playerIndex()
  write('profiles.json', index)
  write('teams.json', teamList())
  fs.mkdirSync(path.join(api, 'teamboard'), { recursive: true })
  fs.mkdirSync(path.join(api, 'teamunits'), { recursive: true })
  const boards = []
  const unitSeasons = []
  for (const season of TEAMBOARD_SEASONS) {
    const board = teamboard(season)
    if (board) {
      write(`teamboard/${season}.json`, board)
      boards.push(season)
    }
    const units = UNIT_SEASONS.includes(season) && teamUnitsDoc(season)
    if (units) {
      write(`teamunits/${season}.json`, units)
      unitSeasons.push(season)
    }
    for (const team of units ? Object.keys(units.teams) : []) {
      const doc = unitsDoc(season, team)
      if (!doc) continue
      fs.mkdirSync(path.join(api, 'units', season), { recursive: true })
      write(`units/${season}/${team}.json`, doc)
    }
  }
  write('teamboard/index.json', { seasons: boards, units: unitSeasons })
  fs.mkdirSync(path.join(api, 'playoffs', 'teamboard'), { recursive: true })
  const runs = TEAMBOARD_SEASONS.filter(season => {
    const board = teamboard(season, 'playoffs')
    if (board) write(`playoffs/teamboard/${season}.json`, board)
    return board
  })
  write('playoffs/teamboard/index.json', { seasons: runs })

  const keys = new Map()
  for (const { label } of ALL_STATS) {
    const key = statKey(label)
    if (keys.has(key)) throw new Error(`stat key ${key} for both ${keys.get(key)} and ${label}`)
    keys.set(key, label)
  }
  const profiles = {}
  const distributions = {}
  for (const type of ['regular', 'playoffs']) {
    const pre = type === 'playoffs' ? 'playoffs/' : ''
    fs.mkdirSync(path.join(api, pre, 'profile'), { recursive: true })
    fs.mkdirSync(path.join(api, pre, 'distribution'), { recursive: true })
    fs.mkdirSync(path.join(api, pre, 'leaderboard'), { recursive: true })
    fs.mkdirSync(path.join(api, 'footprint'), { recursive: true })
    fs.mkdirSync(path.join(api, 'lonestar'), { recursive: true })
    fs.mkdirSync(path.join(api, 'shots'), { recursive: true })
    const boards = leaderboardSeasons(type)
    write(`${pre}leaderboard/index.json`, { seasons: boards })
    for (const season of boards) write(`${pre}leaderboard/${season}.json`, leaderboard(season, { type }))
    const recent = type === 'regular' && leaderboardRecent()
    if (recent) write('leaderboard/recent.json', recent)
    if (type === 'regular') {
      write('glossary.json', glossaryDoc())
      write('carryover.json', carryoverDoc())
    }
    if (type === 'playoffs') {
      fs.mkdirSync(path.join(api, pre, 'leaderboard', 'delta'), { recursive: true })
      for (const season of boards) {
        const doc = leaderboardDelta(season)
        if (doc) write(`${pre}leaderboard/delta/${season}.json`, doc)
      }
    }
    for (const season of lineupSeasons(type)) {
      const pool = lineupLeague(type, season)
      if (pool) write(`${pre}lineups-league-${season}.json`, pool)
    }
    profiles[type] = 0
    for (const slug of [...index.map(p => p.slug), ...aliasSlugs()]) {
      const doc = buildProfile(slug, { type })
      if (!doc) continue
      write(`${pre}profile/${slug}.json`, packPeople(doc))
      profiles[type]++
      if (type === 'regular' && doc.footprint) write(`footprint/${slug}.json`, footprintDoc(slug))
      if (type === 'regular' && doc.lonestar) write(`lonestar/${slug}.json`, lonestarDoc(slug))
      const dots = type === 'regular' && shotDotsOf(slug)
      if (dots) write(`shots/${slug}.json`, dots)
    }
    for (const [key, label] of keys) {
      const doc = distribution(label, { type })
      if (doc) write(`${pre}distribution/${key}.json`, doc)
    }
    distributions[type] = fs.readdirSync(path.join(api, pre, 'distribution')).length
  }

  let images = 0
  for (const dir of HEADSHOT_DIRS) {
    if (!fs.existsSync(path.join(ASSETS, dir))) continue
    fs.mkdirSync(path.join(players, dir), { recursive: true })
    for (const file of fs.readdirSync(path.join(ASSETS, dir))) {
      if (!SIZES.some(size => file.endsWith(`-${size}.webp`))) continue
      fs.copyFileSync(path.join(ASSETS, dir, file), path.join(players, dir, file))
      bytes += fs.statSync(path.join(players, dir, file)).size
      images++
    }
  }
  return { profiles, distributions, images, bytes }
}

if (require.main === module) {
  const at = process.argv.indexOf('--out')
  if (at === -1 || !process.argv[at + 1]) {
    console.error('usage: node scripts/export-static.js --out <dir>')
    process.exit(1)
  }
  const out = path.resolve(process.argv[at + 1])
  const r = exportStatic(out)
  console.log(`export-static -> ${out}: ${r.profiles.regular} + ${r.profiles.playoffs} playoff profiles, ${r.distributions.regular} + ${r.distributions.playoffs} playoff distributions, ${r.images} images, ${(r.bytes / 1e6).toFixed(1)} MB`)
}

module.exports = { exportStatic, packPeople }
