const test = require('node:test')
const assert = require('node:assert')
const { slugify, loadSheet, regularSeasonKeys, seasonFromKey: seasonOf, num } = require('../lib/players')
const { percentileOf } = require('../lib/percentile')
const { ALL_STATS, RELATIVE, SHIFT_STATS } = require('../lib/stats')
const { buildProfile, unitsDoc, rolesDoc, footprintOf, leaderboard, leaderboardDelta, leaderboardRecent, lonestarDoc, playerIndex, teamList, distribution, lineupLeague, weightedMean, pullOffsets, fillWindows } = require('../lib/profile')

// An illustrated portrait, as approved or in its jersey layers (lib/jerseys.js).
const ILLUSTRATED = ['portrait', 'jersey']

test('slugify strips diacritics, periods and undecomposable letters', () => {
  assert.strictEqual(slugify('Nikola Jokić'), 'nikola-jokic')
  assert.strictEqual(slugify('Nikola Jokic'), 'nikola-jokic')
  assert.strictEqual(slugify('O.G. Anunoby'), 'og-anunoby')
  assert.strictEqual(slugify('Ömer Aşık'), 'omer-asik')
  assert.strictEqual(slugify('Kristaps Porziņģis'), 'kristaps-porzingis')
})

test('season keys run oldest to newest across the century (dailycat-97 before dailycat-00)', () => {
  const seasons = regularSeasonKeys().map(seasonOf)
  assert.deepStrictEqual(seasons, [...seasons].sort())
  assert.strictEqual(seasons[0], '1996-97')
})

test('percentileOf ranks ties together and respects lower-is-better', () => {
  const pool = [1, 2, 2, 3, 4]
  assert.strictEqual(percentileOf(2, pool), 20)
  assert.strictEqual(percentileOf(4, pool), 80)
  assert.strictEqual(percentileOf(1, pool, true), 80)
  assert.strictEqual(percentileOf(null, pool), null)
})

test('fillWindows: in the season being played a player with no rim contests yet keeps his 2yr window', () => {
  const rows = entries => ({ rows: new Map(entries) })
  const seasons = new Map([
    ['2025-26', rows([['a', { MP: '1000' }]])],
    ['2026-27', rows([['a', { MP: '30' }], ['b', { MP: '30', '2yr Def FGA < 6 per36': '2.0', 'perc2yr Def FGA < 6 per36': '0.00' }]])]
  ])
  const one = {
    '2025-26': { a: { 'Def FGA <6ft /36': 3, 'Def FGA Diff%': -4 } },
    '2026-27': { a: { 'Def FGA <6ft /36': 0 } }
  }
  fillWindows(seasons, one)
  const [a, b] = ['a', 'b'].map(slug => seasons.get('2026-27').rows.get(slug))
  // (3 x 1000 + 0 x 30) / 1030 minutes; the percentage weighted by contests.
  assert.strictEqual(a['2yr Def FGA < 6 per36'], '2.9')
  assert.strictEqual(a['2yr Def FGA Diff%'], '-4.0')
  assert.deepStrictEqual([a['perc2yr Def FGA < 6 per36'], b['perc2yr Def FGA < 6 per36']], ['0.50', '0.00'])
  // The shooting stats are one season's now: nothing to fill.
  assert.strictEqual(a['Wide Open 3s/36'], undefined)
})

test('weightedMean ignores missing values and zero weights', () => {
  assert.strictEqual(weightedMean([[10, 1], [20, 3], [null, 5], [99, 0]]), 17.5)
  assert.strictEqual(weightedMean([[null, 1]]), null)
})

test('pullOffsets measures each season key against the latest pull', () => {
  const seasons = new Map([
    ['2023-24', { source: 'daily', rows: new Map([['a', { Age: '30.0' }], ['b', { Age: '25.0' }]]) }],
    ['2024-25', { source: 'daily', rows: new Map([['a', { Age: '31.1' }], ['b', { Age: '26.1' }]]) }]
  ])
  const { offsets, latestEndYear } = pullOffsets(seasons)
  assert.ok(Math.abs(offsets.get('2023-24') - 1.1) < 1e-9)
  assert.strictEqual(offsets.get('2024-25'), 0)
  assert.strictEqual(latestEndYear, 2025)
})

test('categories are the file\'s: its names, its order, every column it files under one', () => {
  const { tabsOf, TABS, LOWER_BETTER } = require('../lib/stats')
  assert.deepStrictEqual(tabsOf(['Player', 'Tm', 'LIFT', 'New stat', 'Pts 75', 'More LIFT', 'percLIFT'], ['Category', 'None', 'Impact', 'New Cat', 'Offense', 'Impact']),
    [['impact', 'Impact', [['LIFT', 'LIFT'], ['More LIFT', 'More LIFT']]], ['new-cat', 'New Cat', [['New stat', 'New stat']]], ['offense', 'Offense', [['Pts / 75', 'Pts 75']]]])
  const { header, category } = loadSheet(regularSeasonKeys().pop())
  assert.deepStrictEqual(TABS.flatMap(([, name, rows]) => rows.map(([, column]) => [column, name])).sort(), header.map((h, i) => [h, category[i]]).filter(([h, c]) => c && c !== 'None' && h !== 'Player').sort())
  assert.ok(LOWER_BETTER.has('cTOV%') && !LOWER_BETTER.has('LIFT'))
})

test('CORP adds up over his seasons, and the season being played has none yet', () => {
  const p = buildProfile('nikola-jokic')
  const { vals, career, sum } = p.stats.CORP
  assert.strictEqual(sum, true)
  assert.ok(Math.abs(career - vals.reduce((a, v) => a + (v ? v.n : 0), 0)) < 1e-3)
  assert.ok(career > 100)
  assert.strictEqual(leaderboard('2025-26').stats.CORP.sum, true)
})

test('every mapped stat column exists in the latest season pull', () => {
  const keys = regularSeasonKeys()
  const header = loadSheet(keys[keys.length - 1]).header
  for (const { label, column } of ALL_STATS) {
    if (column) assert.ok(header.includes(column), `${label} -> ${column}`)
  }
})

test('profile: league average is 0 for relative stats and minutes-weighted otherwise', () => {
  const p = buildProfile('nikola-jokic')
  assert.strictEqual(p.name.startsWith('Nikola Jok'), true)
  for (const label of RELATIVE) assert.ok(p.stats[label].lg.every(v => v === 0 || v === null), label)

  const keys = regularSeasonKeys()
  const rows = loadSheet(keys[keys.length - 1]).rows
  const expected = weightedMean(rows.map(r => [num(r.Load), num(r.MP)]))
  // To the profile's 4 decimals.
  assert.ok(Math.abs(p.stats.Load.lg[p.stats.Load.lg.length - 1] - expected) <= 5e-5)
  // Shooting percentages are averaged over shots: weight = attempt rate x minutes.
  const drivesTs = weightedMean(rows.map(r => [num(r['Drives TS%']), num(r['Drives/36']) * num(r.MP)]))
  assert.ok(Math.abs(p.stats['Drives TS%'].lg[p.stats['Drives TS%'].lg.length - 1] - drivesTs) <= 5e-5)
})

test('profile: traded seasons are labelled', () => {
  const harden = buildProfile('james-harden')
  assert.strictEqual(harden.seasons.find(s => s.season === '2021-22').tm, '2 TM')
  assert.deepStrictEqual(harden.seasons.find(s => s.season === '2025-26').teams, ['LAC', 'CLE'])
  assert.deepStrictEqual(harden.seasons.find(s => s.season === '2023-24').teams, ['LAC'])
})

test('profile: seasons start at 1996-97', () => {
  const lebron = buildProfile('lebron-james')
  assert.strictEqual(lebron.seasons[0].season, '2003-04')
  assert.ok(lebron.seasons.length >= 23)
  // His rise score reads every playoff run, from his first (2005-06).
  assert.strictEqual(lebron.riser.span[0], 2006)
  const iverson = buildProfile('allen-iverson')
  assert.strictEqual(iverson.seasons[0].season, '1996-97')
  assert.strictEqual(iverson.seasons[iverson.seasons.length - 1].season, '2009-10')
  // A career over by 2000: Ben's Format export has every season of it, his 20-game 1999-00
  // too, and his Footprint from play-by-play (an NBA id from bio.json).
  const barkley = buildProfile('charles-barkley')
  assert.deepStrictEqual(barkley.seasons.map(s => s.season), ['1996-97', '1997-98', '1998-99', '1999-00'])
  assert.ok(barkley.footprint.seasons.includes('1999-00'))
})

test('profile: a past season\'s rotation sets each starter by his position that season', () => {
  // The sheet has no position estimate before 2000-01, so the 1996-97 Rockets' five take
  // their listed ones (Basketball-Reference's): Olajuwon at center, not shooting guard.
  const card = buildProfile('hakeem-olajuwon').seasons.find(s => s.season === '1996-97').card
  assert.deepStrictEqual(card.rotation.rows.map(r => [r.pos, r.players[0].name]), [['PG', 'Matt Maloney'], ['SG', 'Clyde Drexler'], ['SF', 'Mario Elie'], ['PF', 'Charles Barkley'], ['C', 'Hakeem Olajuwon']])
})

test('profile: a past rotation places players without a profile by their listed position', () => {
  // Jim McIlvaine starts at center (not SF, which pushed Kemp to C).
  const rows = buildProfile('gary-payton').seasons.find(s => s.season === '1996-97').card.rotation.rows
  assert.deepStrictEqual(rows.map(r => [r.pos, r.players[0].name]), [['PG', 'Gary Payton'], ['SG', 'Hersey Hawkins'], ['SF', 'Detlef Schrempf'], ['PF', 'Shawn Kemp'], ['C', 'Jim McIlvaine']])
  const stewart = rows.flatMap(r => r.players).find(p => p.name === 'Larry Stewart')
  assert.ok(stewart && stewart.hasProfile)
  // The Spurs' Charles Smith (not bio.json's charles-smith, a later one) has none, placed by
  // his listed PF. (Ruben Nembhard was the case until Ben's 2026-12 export, which has every
  // player from 0 minutes up, so him too.)
  const spurs = buildProfile('david-robinson').seasons.find(s => s.season === '1996-97').card.rotation.rows
  const smith = spurs.find(r => r.pos === 'PF').players.find(p => p.name === 'Charles Smith')
  assert.ok(smith && !smith.hasProfile)
})

test('units view: each player carries his position that season, as the rotation sets it', () => {
  // 1996-97 has no sheet estimate: Olajuwon and Maloney take their listed C and PG.
  const pos = Object.fromEntries(unitsDoc('1996-97', 'HOU').players.map(p => [p.name, p.pos]))
  assert.strictEqual(pos['Hakeem Olajuwon'], 5)
  assert.strictEqual(pos['Matt Maloney'], 1)
})

test('role combos: every five a team used, with its players’ roles that season', () => {
  const doc = rolesDoc('2024-25', 'BOS')
  const units = unitsDoc('2024-25', 'BOS')
  assert.ok(doc.lineups.every(l => l.length === 11))
  assert.ok(doc.lineups.length > units.units[5].length)
  assert.strictEqual(doc.lineups.reduce((a, l) => a + l[8], 0), units.total.t[0])
  // The mixes hold every lineup's counts.
  assert.deepStrictEqual(doc.mixes.reduce((a, m) => a.map((v, i) => v + m[i])), [...units.total.t, ...units.total.o])
  assert.match(doc.players.find(p => p.name === 'Jayson Tatum').role, /Creator/)
  assert.strictEqual(rolesDoc('2024-25', 'SEA'), null)
  // No NBA id in the bios, so found by name.
  assert.match(rolesDoc('2025-26', 'ORL').players.find(p => p.name === 'Noah Penda').role, /Spot-Up/)
})

test('profile: depth chart flags which players have a profile', () => {
  const players = buildProfile('donovan-mitchell').depth.rows.flatMap(r => r.players)
  assert.ok(players.length)
  for (const pl of players) assert.strictEqual(pl.hasProfile, buildProfile(pl.slug) !== null, pl.slug)
  assert.ok(players.some(pl => pl.hasProfile))
})

test('shot shift: league baseline covers every shot in the pulled players\' zones', () => {
  const fs = require('fs')
  const path = require('path')
  const dir = path.join(__dirname, '..', 'data', 'shotshift')
  const files = fs.readdirSync(dir).map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))
  const { league } = files[0]
  for (const zone of Object.keys(files[0].zones)) {
    const pulled = files.reduce((s, f) => s + f.zones[zone].rest.fga + f.zones[zone].recent.fga, 0)
    assert.ok(league[zone].fga >= pulled, zone)
    assert.ok(league[zone].fgm <= league[zone].fga, zone)
  }
  assert.ok(files.every(f => JSON.stringify(f.league) === JSON.stringify(league)))
})

// A season under 30 days old has no shifts yet (scripts/recent-shift.js).
test('recent shift: each stat carries the spread of season values across players', { skip: !Object.keys(require('../data/recent-shift.json').players).length && 'no shifts yet' }, () => {
  const doc = require('../data/recent-shift.json')
  // A player NBA.com's touches missed (they can run a night behind) has no Time of Poss %.
  const stats = buildProfile(Object.keys(doc.players).find(slug => doc.players[slug].length === SHIFT_STATS.length)).recentShift.stats
  assert.deepStrictEqual(stats.map(r => r.stat), SHIFT_STATS.map(([stat]) => stat))
  for (const r of stats) {
    const v = Object.values(doc.players).flatMap(rows => rows.filter(x => x.stat === r.stat).map(x => x.season.value))
    const mean = v.reduce((a, b) => a + b, 0) / v.length
    const sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length)
    assert.ok(Math.abs(r.spread - sd) < 1e-9, r.stat)
    assert.ok(r.spread > 0, r.stat)
  }
})

test('profile: last season\'s players count as active in the new season\'s first three weeks, and only then', () => {
  const [last, newest] = regularSeasonKeys().slice(-2).map(seasonOf)
  const first = Object.values(require(`../data/footprint/${newest}/games.json`).games).sort()[0]
  const grace = Date.now() - Date.parse(first) < 21 * 864e5
  const depth = require('../data/depth/_index.json')
  // Last seen last season, on no depth chart: active and not retired only in the grace.
  const x = playerIndex().find(p => p.seasons[1] === last.replace('-', '–') && !depth[p.slug])
  const p = buildProfile(x.slug)
  assert.deepStrictEqual([x.active, p.active, p.retired], [grace, grace, !grace])
})

test('recent shift: a season under 30 days old sets the season so far against last season, and every profile carries its window', { skip: !!require('../data/recent-shift.json').window.restEnd && 'the season is 30+ days old' }, () => {
  const doc = require('../data/recent-shift.json')
  const keys = regularSeasonKeys().slice(-2)
  const [was, now] = keys.map(key => loadSheet(key).rows.find(r => slugify(r.Player) === 'shai-gilgeous-alexander'))
  const p = buildProfile('shai-gilgeous-alexander')
  assert.deepStrictEqual([p.recentShift.season, p.recentShift.window], [doc.season, doc.window])
  assert.ok(p.recentShift.stats.some(r => r.stat === 'BPM'))
  for (const r of p.recentShift.stats) {
    const column = SHIFT_STATS.find(([stat]) => stat === r.stat)[1]
    assert.deepStrictEqual([r.season.value, r.recent.value], [num(was[column]), num(now[column])], r.stat)
  }
  // His shots so far against last season's history files.
  const last = require(`../data/history/shot-bands/${seasonOf(keys[0])}.json`).players[require('../data/bio.json')['shai-gilgeous-alexander'].nbaId]
  assert.deepStrictEqual(p.shotShift.zones.rim.rest, { fga: last[0], fgm: last[1] })
  assert.deepStrictEqual(p.shotShift.zones.rim.recent, require('../data/shotshift/shai-gilgeous-alexander.json').zones.rim.recent)
  const out = buildProfile('shaquille-o-neal')
  assert.deepStrictEqual(out.recentShift, { season: doc.season, window: doc.window, stats: [] })
  assert.strictEqual(out.shotShift, null)
})

test('shift cards: Time of Poss % for the seasons that have it, in the career view, and the playoffs since tracking began', () => {
  const has = shift => !!shift && shift.stats.some(r => r.stat === 'Time of Poss %')
  const wade = buildProfile('dwyane-wade')
  const career = season => wade.seasons.find(s => s.season === season).career
  assert.ok(has(career('2015-16')))
  // Ben's Format export has it back to 1996-97, before NBA.com's tracking; his playoff export from 2013-14.
  assert.ok(has(career('2009-10')))
  const po = buildProfile('lebron-james', { type: 'playoffs' })
  const run = season => po.seasons.find(s => s.season === season).shift
  assert.ok(run('2017-18').stats.some(r => r.stat === 'BPM'))
  assert.ok(has(run('2017-18')))
  assert.ok(!has(run('2011-12')))
})

test('player index: active players without a portrait are ordered by (BPM + 2) x minutes over 3 seasons, weighted 1/2/3', () => {
  const seasons = regularSeasonKeys().slice(-3).map((key, i) => [new Map(loadSheet(key).rows.map(r => [slugify(r.Player), r])), i + 1])
  const value = slug => seasons.reduce((sum, [rows, w]) => {
    const r = rows.get(slug)
    return r && num(r.BPM) !== null && num(r.MP) !== null ? sum + w * (num(r.BPM) + 2) * num(r.MP) : sum
  }, 0)
  const group = playerIndex().filter(p => p.active && !ILLUSTRATED.includes(p.headshot))
  // Shrinks as portraits are added; it just needs enough players to test the order.
  assert.ok(group.length > 50)
  for (let i = 1; i < group.length; i++) assert.ok(value(group[i - 1].slug) >= value(group[i].slug) - 1e-6, `${group[i - 1].slug} before ${group[i].slug}`)
})

test('index: each player\'s best season is his top LIFT among seasons of 800+ minutes', () => {
  const index = new Map(playerIndex().map(p => [p.slug, p]))
  for (const slug of ['nikola-jokic', 'stephen-curry', 'tim-duncan', 'karl-malone']) {
    const p = buildProfile(slug)
    const qualified = p.seasons.map((s, i) => ({ season: s.season, mp: s.mp, lift: p.stats.LIFT.vals[i].n })).filter(s => s.mp >= 800 && s.lift !== null)
    const top = qualified.reduce((a, b) => (b.lift > a.lift ? b : a))
    assert.deepStrictEqual([index.get(slug).bestSeason.season, index.get(slug).bestSeason.lift], [top.season, top.lift], slug)
  }
})

test('profile: a player whose listed name changed is one player (joined by NBA id)', () => {
  const p = buildProfile('jimmy-butler-iii')
  assert.strictEqual(p.seasons[0].season, '2012-13')
  assert.strictEqual(p.seasons.filter(s => s.season <= '2025-26').length, 14)
  // The old spelling's slug opens the same merged profile.
  assert.strictEqual(buildProfile('jimmy-butler').slug, 'jimmy-butler-iii')
  const slugs = playerIndex().map(x => x.slug)
  for (const old of ['jimmy-butler', 'juan-hernangomez', 'kenyon-martin-jr', 'kevin-knox', 'marcus-morris']) assert.ok(!slugs.includes(old), old)
})

test('profile: bio carries the draft pick, or undrafted', () => {
  assert.deepStrictEqual(buildProfile('josh-hart').bio.draft, { year: 2017, round: 1, overall: 30, team: 'UTA' })
  assert.deepStrictEqual(buildProfile('nikola-jokic').bio.draft, { year: 2014, round: 2, overall: 41, team: 'DEN' })
  assert.deepStrictEqual(buildProfile('fred-vanvleet').bio.draft, { undrafted: true })
  // Teams every season, those under the minutes floor too: Curry's 26-game 2011-12 has no
  // season row but still a team.
  const curry = buildProfile('stephen-curry')
  assert.ok(!curry.seasons.some(s => s.season === '2011-12'))
  assert.deepStrictEqual(curry.bio.teamsBySeason['2011-12'], ['GSW'])
})

test('profile: a past player\'s seasons against the rest of his career', () => {
  // Shaq is out of the latest season: each season carries `career`, its stats against his
  // other seasons' minutes-weighted and his shots by band against theirs.
  const p = buildProfile('shaquille-o-neal')
  assert.strictEqual(p.active, false)
  assert.strictEqual(p.retired, true)
  // Out of the latest season but on a current depth chart: the same view, not retired, and
  // active in the library.
  const ad = buildProfile('anthony-davis')
  assert.deepStrictEqual([ad.active, ad.retired], [false, false])
  assert.strictEqual(playerIndex().find(x => x.slug === 'anthony-davis').active, true)
  const i = p.seasons.findIndex(s => s.season === '1999-00')
  const bpm = p.seasons[i].career.stats.find(r => r.stat === 'BPM')
  assert.strictEqual(bpm.recent.value, p.stats.BPM.vals[i].n)
  const others = p.seasons.map((s, j) => [j === i || !p.stats.BPM.vals[j] ? null : p.stats.BPM.vals[j].n, s.mp]).filter(([v, w]) => v !== null && w)
  assert.ok(Math.abs(bpm.season.value - others.reduce((a, [v, w]) => a + v * w, 0) / others.reduce((a, [, w]) => a + w, 0)) < 1e-9)
  const rim = p.seasons[i].career.shots.zones.rim
  assert.ok(rim.recent.fga > 0 && rim.rest.fga > rim.recent.fga)
  // An active player's seasons carry it too: the card is his view of his past seasons.
  const curry = buildProfile('stephen-curry')
  assert.strictEqual(curry.active, true)
  assert.ok(curry.seasons.every(s => s.career))
})

test('profile: unknown players return null', () => {
  assert.strictEqual(buildProfile('not-a-player'), null)
})

test('profile: tracking stats come from the stats sheet, every season since 2013-14', () => {
  const p = buildProfile('lebron-james')
  const at = season => p.seasons.findIndex(s => s.season === season)
  const row = loadSheet('dailycat-26').rows.find(r => r.Player === 'LeBron James')
  assert.strictEqual(p.stats['Drives / 36'].vals[at('2025-26')].n, num(row['Drives/36']))
  // Drives and < 6 ft defense were blank for these seasons before the sheet's
  // tracking tabs followed the season (docs/data-pull-audit.md #70-74).
  assert.ok(p.stats['Drives / 36'].vals[at('2017-18')])
  for (const season of ['2023-24', '2024-25', '2025-26']) assert.ok(p.stats['Def FGA <6ft /36'].vals[at(season)], season)
  for (const label of ['Drives / 36', 'Pullup 3%', 'Time of Poss %']) {
    for (const v of p.stats[label].vals) if (v) assert.ok(v.p >= 0 && v.p <= 100, label)
  }
})

test("distribution: a season's sorted pool values, which place the player at his percentile", () => {
  const d = distribution('Drives / 36')
  const values = d.seasons['2025-26']
  assert.ok(values.length > 250)
  assert.ok(values.every((v, i) => i === 0 || values[i - 1] <= v))
  const p = buildProfile('pascal-siakam')
  const v = p.stats['Drives / 36'].vals[p.seasons.findIndex(s => s.season === '2025-26')]
  // The share of the pool below him matches his percentile.
  assert.ok(Math.abs(Math.round((values.filter(x => x < v.n).length / values.length) * 100) - v.p) <= 1)
  assert.strictEqual(distribution('DRTG On').lowerBetter, true)
  assert.strictEqual(distribution('Not a stat'), null)
})

test('wowy: rows are typed and the teammates they name link to their profiles', () => {
  const w = buildProfile('nikola-jokic').wowy
  assert.deepStrictEqual(w.rows.map(r => r.kind), ['on', 'off', 'without', 'without', 'without', 'neither'])
  assert.deepStrictEqual(w.rows.map(r => r.mate && r.mate.slug), [null, null, 'jamal-murray', 'tim-hardaway-jr', 'bruce-brown', 'jamal-murray'])
  // Every named teammate across the league resolves to one player.
  for (const p of playerIndex().filter(x => x.active)) {
    const x = buildProfile(p.slug).wowy
    if (x) for (const r of x.rows) if (r.kind === 'without' || r.kind === 'neither') assert.ok(r.mate, `${p.slug}: ${r.label}`)
  }
})

test('lineups: on/off agree with the WOWY pull and teammates link to profiles', () => {
  const p = buildProfile('nikola-jokic')
  const L = p.lineups
  assert.strictEqual(L.team, p.wowy.team)
  const [on, off] = p.wowy.rows
  assert.strictEqual(L.on.minutes, on.minutes)
  assert.strictEqual(L.on.net, Math.round(on.net * 10) / 10)
  assert.strictEqual(L.off.net, Math.round(off.net * 10) / 10)
  for (const k of [2, 3, 4, 5]) {
    assert.strictEqual(L.units[k].mostUsed.mates.length, k - 1)
    assert.ok(L.units[k].best.minutes >= L.floors[k], k)
  }
  // Options let the site pick the best at any minimum; at the default it's the same unit.
  for (const k of [2, 3, 4, 5]) {
    const [ids, minutes, net] = L.units[k].options.find(([, m]) => m >= L.floors[k])
    assert.deepStrictEqual({ minutes, net, names: ids.map(id => L.people[id].name) }, { minutes: L.units[k].best.minutes, net: L.units[k].best.net, names: L.units[k].best.mates.map(m => m.name) }, k)
  }
  assert.strictEqual(L.mates[0].slug, 'jamal-murray')
  assert.strictEqual(L.self.slug, 'nikola-jokic')
  assert.ok(ILLUSTRATED.includes(L.self.headshot))
  assert.ok(L.units[3].best.mates.every(m => m.headshot && m.headshotVersion))
  for (const m of [...L.units[5].mostUsed.mates, ...L.mates]) assert.ok(m.slug, m.name)
  // The league pool the tooltip draws is the one the ranks count against.
  const lg = lineupLeague()
  for (const k of [2, 3, 4, 5]) {
    assert.strictEqual(lg.nets[k].length, L.units[k].best.rank.of, k)
    assert.strictEqual(lg.nets[k].filter(n => n > L.units[k].best.net).length + 1, L.units[k].best.rank.rank, k)
  }
})

test('team list: all 30 teams with nickname and a depth chart whose players say if they have a profile', () => {
  const teams = teamList()
  assert.strictEqual(teams.length, 30)
  const den = teams.find(t => t.team === 'DEN')
  assert.strictEqual(den.name, 'Nuggets')
  assert.deepStrictEqual(den.depth.rows.map(r => r.pos), ['PG', 'SG', 'SF', 'PF', 'C'])
  assert.ok(den.depth.rows.find(r => r.pos === 'C').players.some(p => p.slug === 'nikola-jokic' && p.hasProfile))
})

test('headshot: the illustrated portrait wins, else the NBA.com fallback, else none', () => {
  assert.strictEqual(buildProfile('jayson-tatum').headshot, 'portrait')
  // Any player still on the NBA.com fallback (who that is changes as portraits are added).
  const index = playerIndex()
  const fallback = index.find(p => p.headshot === 'nba')
  assert.ok(fallback)
  assert.strictEqual(buildProfile(fallback.slug).headshot, 'nba')
  // Any player with neither (NBA.com serves a silhouette, so no fallback was made).
  const none = buildProfile(index.find(p => !p.headshot).slug)
  assert.strictEqual(none.headshot, null)
  assert.strictEqual(none.headshotVersion, null)
  const firstOther = index.findIndex(p => !ILLUSTRATED.includes(p.headshot))
  assert.ok(index.slice(firstOther).every(p => !ILLUSTRATED.includes(p.headshot)), 'portraits lead the index')
})

test('headshot: the version follows the image, not its modified time (a fresh checkout keeps every URL)', () => {
  const fs = require('fs')
  const path = require('path')
  const slug = playerIndex().find(p => p.headshot === 'nba').slug
  const file = path.join(__dirname, '..', 'assets', 'players', 'nba', `${slug}-100.webp`)
  const before = buildProfile(slug).headshotVersion
  const { atime, mtime } = fs.statSync(file)
  try {
    fs.utimesSync(file, atime, new Date('2001-01-01'))
    assert.strictEqual(buildProfile(slug).headshotVersion, before)
  } finally {
    fs.utimesSync(file, atime, mtime)
  }
})

test('playoffs profile: his runs in the regular profile\'s shape, percentiles from the playoff sheet', () => {
  const { playoffSeasonKeys } = require('../lib/players')
  const keys = playoffSeasonKeys().filter(k => seasonOf(k) >= '2013-14')
  const p = buildProfile('nikola-jokic', { type: 'playoffs' })
  assert.strictEqual(p.seasonType, 'playoffs')
  const runs = keys.filter(k => loadSheet(k).rows.some(r => slugify(r.Player) === 'nikola-jokic'))
  assert.deepStrictEqual(p.seasons.filter(s => !s.empty).map(s => s.season), runs.map(seasonOf))
  const last = loadSheet(runs[runs.length - 1]).rows.find(r => slugify(r.Player) === 'nikola-jokic')
  const bpm = p.stats.BPM.vals[p.seasons.findIndex(s => s.season === seasonOf(runs[runs.length - 1]))]
  assert.strictEqual(bpm.n, num(last.BPM))
  assert.strictEqual(bpm.p, Math.round(num(last.percBPM) * 100))
  // Identity comes from the regular season.
  const r = buildProfile('nikola-jokic')
  assert.deepStrictEqual([p.name, p.team, p.bio], [r.name, r.team, r.bio])
  assert.deepStrictEqual(p.playoffs, r.playoffs)
})

test('a stat\'s decimals follow the sheet\'s rounding row, never past its values\'', () => {
  // Shooting+ is "0" (Ben's export writes it 142.2), BPM has none set.
  const d = leaderboard('2025-26')
  assert.strictEqual(d.stats['Shooting+'].dec, 0)
  assert.strictEqual(d.stats.BPM.dec, 1)
  // Good:Bad Pass is "1.00", but its values carry one place.
  assert.strictEqual(d.stats['Good:Bad Pass'].dec, 1)
})

test('multi-year stats say how many seasons they span in the regular season only', () => {
  const r = buildProfile('nikola-jokic')
  const p = buildProfile('nikola-jokic', { type: 'playoffs' })
  // Ben's shooting splits are one season's; his 3yr windows aren't stats here.
  assert.strictEqual(r.stats['Pullup 3%'].years, null)
  assert.strictEqual(r.stats['Def FGA <6ft /36'].years, 2)
  assert.strictEqual(r.stats.BPM.years, null)
  assert.ok(Object.values(p.stats).every(s => s.years === null))
})

test('playoffs profile: the playoff sheet\'s pulls from 1996-97', () => {
  // Duncan's first run is his rookie year's; before 2000-01 the sheet takes its games from
  // the archive, so rTS% (and BPM on it) is against his opponents, not raw TS%.
  const duncan = buildProfile('tim-duncan', { type: 'playoffs' })
  const first = duncan.seasons.findIndex(s => !s.empty)
  assert.strictEqual(duncan.seasons[first].season, '1997-98')
  assert.ok(Math.abs(duncan.stats['rTS%'].vals[first].n) < 8)
  // Chris Paul's 2007-08 run: New Orleans' code then (NOH) has its opponents' averages.
  const paul = buildProfile('chris-paul', { type: 'playoffs' })
  assert.ok(paul.stats['rTS%'].vals[paul.seasons.findIndex(s => s.season === '2007-08')].n !== null)
  // Duncan's 2002-03 run, 24 games and 1,021 minutes, with every stat the pull has.
  const i = duncan.seasons.findIndex(s => s.season === '2002-03')
  assert.deepStrictEqual([duncan.seasons[i].gp, duncan.seasons[i].mp, duncan.seasons[i].tm], [24, 1021, 'SAS'])
  assert.ok(duncan.stats.BPM.vals[i].n > 5 && duncan.stats.OBPM.vals[i].n !== null)
})

test('playoffs card: each run against its own regular season', () => {
  const p = buildProfile('nikola-jokic', { type: 'playoffs' })
  const run = p.seasons.find(s => s.season === '2022-23')
  const season = run.shift.season
  assert.strictEqual(season, '2022-23')
  const rs = loadSheet(`dailycat-${season.slice(-2)}`).rows.find(r => slugify(r.Player) === 'nikola-jokic')
  const po = loadSheet(`dailycat-playoffs-${season.slice(-2)}`).rows.find(r => slugify(r.Player) === 'nikola-jokic')
  const bpm = run.shift.stats.find(s => s.stat === 'BPM')
  assert.deepStrictEqual([bpm.season.value, bpm.recent.value], [num(rs.BPM), num(po.BPM)])
  assert.ok(bpm.spread > 0)
})

test('playoffs card: once the shot pull is on a newer season, the map\'s regular season comes from history', () => {
  const po = require('../data/playoffs/shots/shai-gilgeous-alexander.json')
  const bands = require(`../data/history/shot-bands/${po.season}.json`)
  const mine = bands.players[require('../data/bio.json')['shai-gilgeous-alexander'].nbaId]
  const map = buildProfile('shai-gilgeous-alexander', { type: 'playoffs' }).shotShift
  assert.strictEqual(map.season, po.season)
  bands.bands.forEach((zone, k) => {
    assert.deepStrictEqual(map.zones[zone].rest, { fga: mine[2 * k], fgm: mine[2 * k + 1] }, zone)
    // The history's packed shots decode to the same attempts and makes.
    const dots = map.shots.filter(x => x[3] === 0 && x[4] === k)
    assert.deepStrictEqual([dots.length, dots.filter(x => x[2] === 1).length], [mine[2 * k], mine[2 * k + 1]], zone)
  })
  assert.deepStrictEqual(map.league.rim, { fga: bands.league[0], fgm: bands.league[1] })
})

test('playoffs profile: a player without playoff runs has an empty one, not none', () => {
  const p = buildProfile('cooper-flagg', { type: 'playoffs' })
  assert.ok(p)
  assert.deepStrictEqual([p.seasons[0].season, p.playoffs.runs, p.recentShift], ['2025-26', 0, null])
  assert.ok(p.seasons.every(s => s.empty))
  assert.deepStrictEqual(p.stats, {})
})

test('profile: a stat with no value in any of his seasons is left out, tabs and all', () => {
  for (const type of ['regular', 'playoffs']) {
    const p = buildProfile('michael-jordan', { type })
    assert.ok(Object.keys(p.stats).length < ALL_STATS.length, type)
    assert.ok(Object.values(p.stats).every(s => s.available), type)
    assert.ok(p.tabs.every(t => t.stats.every(l => p.stats[l])), type)
  }
  assert.ok(buildProfile('michael-jordan').stats.BPM)
})

test('both season types list the same seasons, a season without the type\'s games empty', () => {
  // Rondo: the playoffs he missed (Boston's 2006-07, his injured 2012-13) and the 2020-21
  // regular season under the sheet's minutes floor.
  const r = buildProfile('rajon-rondo')
  const p = buildProfile('rajon-rondo', { type: 'playoffs' })
  assert.deepStrictEqual(p.seasons.map(s => s.season), r.seasons.map(s => s.season))
  const at = (doc, season) => doc.seasons.find(s => s.season === season)
  assert.deepStrictEqual([at(p, '2006-07').empty, at(p, '2006-07').gp, at(p, '2006-07').tm], [true, null, 'BOS'])
  assert.strictEqual(at(r, '2020-21').empty, true)
  assert.ok(!at(p, '2020-21').empty && !at(r, '2006-07').empty)
  const i = p.seasons.findIndex(s => s.season === '2006-07')
  assert.ok(Object.values(p.stats).every(s => s.vals[i] === null && s.lg[i] === null))
})

test('before 2000-01 every season is a row of Ben\'s Format export, nothing worked out', () => {
  const at = (doc, season) => doc.seasons.find(s => s.season === season)
  // Steve Kerr's 1998-99, 732 minutes the historical tab left out: a season of its own now.
  const kerr = at(buildProfile('steve-kerr'), '1998-99')
  assert.ok(!kerr.empty && !kerr.unsourced)
  assert.deepStrictEqual([kerr.mp, kerr.tm], [732, 'SAS'])
  // Kobe's 1996-97: the play-by-play archive's games (67 of his 71), every stat the sheet's.
  const kobe = buildProfile('kobe-bryant')
  const i = kobe.seasons.findIndex(s => s.season === '1996-97')
  const s = kobe.seasons[i]
  assert.deepStrictEqual([s.mp, s.gp, s.tm, s.role], [1010, 67, 'LAL', 'Spot-Up Shooter'])
  assert.ok(!s.derived && !s.unsourced && kobe.stats.OBPM.vals[i] !== null)
  assert.ok(leaderboard('1996-97').players.some(r => r.slug === 'kobe-bryant'))
  assert.ok(buildProfile('kobe-bryant', { type: 'playoffs' }).seasons.every(x => !x.unsourced))
})

test('distribution: playoffs read the playoff runs', () => {
  const { playoffSeasonKeys } = require('../lib/players')
  const key = playoffSeasonKeys().pop()
  const d = distribution('BPM', { type: 'playoffs' })
  assert.strictEqual(d.seasons[seasonOf(key)].length, loadSheet(key).rows.filter(r => num(r.BPM) !== null).length)
})

test('footprint: regular season only, a view for each season since 1996-97 and each span, notable only where the swing clears the bar', () => {
  const p = buildProfile('nikola-jokic')
  // His rookie season on; the profile has only the seasons, the tab fetches the views.
  assert.deepStrictEqual(p.footprint.seasons.slice(0, 11), ['2015-16', '2016-17', '2017-18', '2018-19', '2019-20', '2020-21', '2021-22', '2022-23', '2023-24', '2024-25', '2025-26'])
  const doc = footprintOf('nikola-jokic')
  const n = doc.seasons.length
  assert.deepStrictEqual(doc.seasons, p.footprint.seasons)
  assert.deepStrictEqual(doc.views.slice(0, n).map(v => v.id), [...doc.seasons].reverse())
  assert.strictEqual(doc.views.length, n + (n * (n - 1)) / 2)
  // Each season on his team that season; this season's minutes are the lineup card's (once
  // this season's minutes are enough for a footprint view).
  const latest = doc.views[0]
  assert.deepStrictEqual(latest.spans.map(s => [s.season, s.team]), [[doc.seasons[n - 1], 'DEN']])
  if (p.lineups.season === latest.id) assert.ok(Math.abs(latest.minutes.on - p.lineups.on.minutes) <= 1 && Math.abs(latest.minutes.off - p.lineups.off.minutes) <= 1)
  const two = doc.views.find(v => v.id === '2024-25..2025-26')
  assert.deepStrictEqual(two.spans.map(s => [s.season, s.team]), [['2024-25', 'DEN'], ['2025-26', 'DEN']])
  assert.ok(Math.abs(two.minutes.on - two.spans[0].minutes.on - two.spans[1].minutes.on) <= 1)
  for (const fp of [latest, two]) {
    // The rim is one stat on each end, rim and two-shot free throw points per 100 (attempts
    // and finishing together); on offense, his teammates'.
    assert.strictEqual(fp.effects.length, 17)
    assert.deepStrictEqual(fp.effects.filter(e => /rim/i.test(e.key)).map(e => e.key), ['rimPts', 'oppRimPts'])
    for (const s of fp.effects.filter(e => e.status === 'notable')) {
      assert.ok(Math.abs(s.z) >= 2.5 && s.pctl >= 75, s.key)
      assert.ok(['own', 'replacement', 'partner', 'thin'].includes(s.context.kind))
      if (s.context.mate && s.context.mate.slug) assert.ok(buildProfile(s.context.mate.slug), s.context.mate.slug)
    }
    for (const s of fp.effects.filter(e => e.status !== 'notable')) assert.strictEqual(s.context, null, s.key)
  }
  assert.strictEqual(buildProfile('nikola-jokic', { type: 'playoffs' }).footprint, null)
})

test('footprint: without EPM for the season being played, its defense anchors come from last season\'s', { skip: !!require('../data/epm.json').seasons[seasonOf(regularSeasonKeys().pop())] && 'the export has the season' }, () => {
  const newest = seasonOf(regularSeasonKeys().pop())
  const d = footprintOf('shai-gilgeous-alexander')
  const names = id => d.views.find(v => v.id === id).remove.def.flatMap(o => o.stars.map(x => x.name))
  assert.ok(names(newest).length > 0)
})

test("footprint: teammates' stats leave his own shots out (Giannis's teammates shoot threes)", () => {
  const v = footprintOf('giannis-antetokounmpo').views.find(x => x.id === '2023-24..2024-25')
  // With him on, 57% of his teammates' shots are threes (checked by hand from the
  // possessions), though the whole team's share dips: his own shots are 7% threes.
  const e = v.effects.find(x => x.key === 'tm3Rate')
  assert.ok(e.on >= 56.5 && e.on <= 58.5, e.on)
  assert.strictEqual(e.status, 'notable')
  // Checked without the stars the Lonestar tab sets aside: Lillard, and with Middleton.
  assert.deepStrictEqual(v.remove.off.map(o => o.stars.map(t => t.slug).join('+')), ['damian-lillard', 'damian-lillard+khris-middleton'])
  // When Lillard sits, the lift is still there: not a teammate effect.
  assert.ok(v.remove.off[0].tiles.tm3Rate.diff > 10, v.remove.off[0].tiles.tm3Rate.diff)
  assert.strictEqual(e.mate, false)
  // The built lineups keep what lib/footprint.js reads.
  const doc = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'data', 'footprint', '2024-25', 'lineups', 'MIL.json')))
  const { FIELDS, OWN } = require('../lib/footprint')
  assert.deepStrictEqual(doc.fields, FIELDS)
  assert.deepStrictEqual(doc.own, OWN)
})

test('leaderboard: a season\'s players with each stat as their profiles show it, and Footprint\'s swings in the regular season', () => {
  const d = leaderboard('2025-26')
  assert.deepStrictEqual(d.groups.map(g => g.id), ['impact', 'creation', 'offense', 'rim', 'shooting', 'adv-shooting', 'defense', 'man-defense', 'team', 'transition', 'half-court', 'adj-factors', 'footprint', 'lonestar', 'lonestar-duo'])
  // Every group's stats and their sides (Lonestar's on and off), then the hidden
  // single-season rim-defense columns and Footprint's span weights (in no group).
  const hidden = d.labels.filter(l => !d.groups.some(g => g.stats.some(x => x === l || (d.stats[x].sub || []).includes(l))))
  const fpStats = d.groups.find(g => g.id === 'footprint').stats
  assert.deepStrictEqual(hidden, [...['Def FGA <6ft /36', 'Def FGA Diff%'].map(l => `1yr ${l}`), ...fpStats.map(l => `${l} weight`)])
  // Read the way the stat they stand for is: opponents' FG% is better lower.
  assert.strictEqual(d.stats['1yr Def FGA Diff%'].lowerBetter, d.stats['Def FGA Diff%'].lowerBetter)
  assert.ok(hidden.every(l => d.stats[l].hidden))
  const row = d.players.find(x => x.slug === 'jaylen-brown')
  const p = buildProfile('jaylen-brown')
  const i = p.seasons.findIndex(s => s.season === '2025-26')
  assert.strictEqual(row.mp, p.seasons[i].mp)
  assert.strictEqual(row.age, p.seasons[i].age)
  assert.strictEqual(row.gp, p.seasons[i].gp)
  for (const g of d.groups.filter(g => !['footprint', 'lonestar', 'lonestar-duo'].includes(g.id))) {
    for (const l of g.stats) {
      const k = d.labels.indexOf(l)
      const v = p.stats[l].vals[i]
      assert.deepStrictEqual([row.v[k], row.p[k]], v ? [v.n, v.p] : [null, null], l)
    }
  }
  // His footprint that season: the same swings (to the tenth the site shows), lit where
  // the tab lights them.
  const fp = footprintOf('jaylen-brown').views.find(v => v.id === '2025-26')
  for (const e of fp.effects) {
    const k = d.labels.indexOf(e.effect)
    assert.strictEqual(row.v[k] === null ? null : Number(row.v[k].toFixed(1)), e.status === 'thin' ? null : e.diff, e.effect)
    assert.strictEqual((row.lit || []).includes(k), e.status === 'notable', e.effect)
  }
  assert.strictEqual(leaderboard('2025-26', { type: 'playoffs' }).groups.some(g => g.id === 'footprint'), false)
  assert.strictEqual(leaderboard('1995-96'), null)
})

test('leaderboard: a player\'s seasons averaged by their Footprint weights are his span\'s swings, to the tenth', () => {
  const docs = ['2023-24', '2024-25', '2025-26'].map(s => leaderboard(s))
  const view = footprintOf('jaylen-brown').views.find(v => v.id === '2023-24..2025-26')
  for (const e of view.effects) {
    // As the site's lib/board.js averages a span: each season by the stat's weight column.
    let sum = 0
    let weight = 0
    for (const d of docs) {
      const row = d.players.find(x => x.slug === 'jaylen-brown')
      const v = row.v[d.labels.indexOf(e.effect)]
      const w = row.v[d.labels.indexOf(d.stats[e.effect].weight)]
      if (v === null) continue
      sum += v * w
      weight += w
    }
    assert.strictEqual(weight ? Number((sum / weight).toFixed(1)) : null, e.diff, e.effect)
  }
})

test('leaderboard: Lonestar, each player without his top star, the change with its two sides, regular season only', () => {
  const d = leaderboard('2025-26')
  const at = (slug, l) => d.players.find(x => x.slug === slug).v[d.labels.indexOf(l)]
  assert.deepStrictEqual(d.stats['Net Δ'].sub, ['Net on', 'Net off'])
  const harper = lonestarDoc('dylan-harper')
  const [net, rts, minutes] = ['net', 'rts', 'minutes'].map(k => harper.fields.indexOf(k))
  const two = x => Math.round(x * 100) / 100
  // Harper played most of his minutes without Castle, but his top star is Wembanyama: the
  // stretch All combined would stand on, not the profile tab's first.
  const stretches = harper.views.find(v => v.id === '2025-26').scenarios
  const wemby = stretches.find(s => s.kind === 'one' && s.stars[0].name === 'Victor Wembanyama')
  assert.notStrictEqual(stretches[0], wemby)
  assert.deepStrictEqual(['Net on', 'Net off', 'Net Δ', 'Min off'].map(l => at('dylan-harper', l)), [two(wemby.on[net]), two(wemby.off[net]), two(wemby.off[net] - wemby.on[net]), two(wemby.off[minutes])])
  // A share reads x100, as the tab shows it.
  assert.ok(Math.abs(at('dylan-harper', 'rTS% on') - wemby.on[rts] * 100) < 0.01)
  // After a trade, All combined: Harden without Mitchell in Cleveland and Leonard in LA.
  const all = lonestarDoc('james-harden').views.find(v => v.id === '2025-26').scenarios[0]
  assert.deepStrictEqual(all.parts.map(x => x.stars[0].name), ['Donovan Mitchell', 'Kawhi Leonard'])
  assert.strictEqual(at('james-harden', 'Net off'), two(all.off[net]))
  // The switch: without his top two together, its own labels, the tab's other view. White
  // without Brown and Pritchard (Tatum hurt).
  const duo = lonestarDoc('derrick-white').views.find(v => v.id === '2025-26').scenarios.find(s => s.kind === 'two')
  assert.deepStrictEqual(duo.stars.map(x => x.name), ['Jaylen Brown', 'Payton Pritchard'])
  assert.strictEqual(d.groups.find(g => g.id === 'lonestar-duo').alt, 'lonestar')
  assert.deepStrictEqual(d.stats['Duo Net Δ'].sub, ['Duo Net on', 'Duo Net off'])
  assert.strictEqual(d.stats['Duo Net on'].weight, 'Duo Min on')
  // Each row names who he was without, for its hover: White's two in Boston, Harden's one
  // a team.
  const white = d.players.find(x => x.slug === 'derrick-white').stars
  assert.deepStrictEqual(white['lonestar-duo'].map(x => [x.team, x.stars.map(t => t.name)]), [['BOS', ['Jaylen Brown', 'Payton Pritchard']]])
  assert.deepStrictEqual(d.players.find(x => x.slug === 'james-harden').stars.lonestar.map(x => x.stars.map(t => t.name)), [['Donovan Mitchell'], ['Kawhi Leonard']])
  assert.deepStrictEqual(['Duo Net on', 'Duo Net off', 'Duo Min off'].map(l => at('derrick-white', l)), [two(duo.on[net]), two(duo.off[net]), two(duo.off[minutes])])
  assert.strictEqual(leaderboard('2025-26', { type: 'playoffs' }).groups.some(g => g.id === 'lonestar' || g.id === 'lonestar-duo'), false)
  assert.strictEqual(leaderboardRecent().groups.find(g => g.id === 'lonestar').na, true)
})

test('leaderboard: descriptions match the formulas where the sheet\'s glossary doesn\'t, and a 1yr column drops its window\'s span', () => {
  const { stats } = leaderboard('2025-26')
  assert.match(stats['FTA : Rim FGA'].desc, /^Free throw attempts per field goal attempt at the rim/)
  assert.match(stats['Handle TOV%'].desc, /offensive load$/)
  assert.match(stats['Non-Pass TOV%'].desc, /offensive load$/)
  assert.match(stats['1yr Def FGA Diff%'].desc, /^expected difference/)
})

test('leaderboard: each row has the birth date the site works ages out from', () => {
  const doc = leaderboard('2025-26')
  const born = require('../data/birthdates.json').born
  const jokic = doc.players.find(p => p.slug === 'nikola-jokic')
  assert.strictEqual(jokic.born, '1995-02-19')
  // Every row with a known birth date carries it; the sheet's age stays as the fallback.
  const ids = require('../data/bio.json')
  assert.ok(doc.players.every(p => p.born === (born[(ids[p.slug] || {}).nbaId] || null)))
  assert.strictEqual(buildProfile('nikola-jokic').bio.born, '1995-02-19')
})

test('leaderboard recent: the last 30 days as the sheet scoped them, with the stats it can\'t scope listed but empty', () => {
  const doc = leaderboardRecent()
  const w = require('../data/recent-window.json')
  assert.strictEqual(doc.type, 'recent')
  assert.deepStrictEqual(doc.window, w.window)
  assert.strictEqual(doc.players.length, w.rows.length)
  // A player's values are the window's row, ranked among the window's players.
  const [row] = w.rows
  const pl = doc.players.find(p => p.slug === slugify(row.Player))
  const k = doc.labels.indexOf('rTS%')
  assert.strictEqual(pl.v[k], Number(row['rTS%']))
  assert.ok(pl.p[k] >= 0 && pl.p[k] <= 100)
  assert.strictEqual(pl.mp, Number(row.MP))
  // Season-level and tracking stats have no 30-day values; Team, Footprint and Lonestar are out.
  for (const l of ['C&S 3%', 'Team Net', 'Net On/Off']) {
    assert.strictEqual(doc.stats[l].na, true, l)
    assert.ok(doc.players.every(p => p.v[doc.labels.indexOf(l)] === null), l)
  }
  // But Time of Poss %: NBA.com's touches over the window (the Mac's pull) when they're the
  // season's, ranked among the window's players; else it's season-level too.
  const touches = require('../data/recent-touches.json')
  const top = doc.labels.indexOf('Time of Poss %')
  const nbaId = slug => (require('../data/bio.json')[slug] || {}).nbaId
  assert.strictEqual(!!doc.stats['Time of Poss %'].na, touches.season !== w.season)
  if (touches.season === w.season) {
    for (const p of doc.players) assert.strictEqual(p.v[top], num((touches.players[nbaId(p.slug)] || {}).recent), p.slug)
    assert.ok(doc.players.filter(p => p.v[top] !== null).length > doc.players.length * 0.9)
    assert.ok(doc.players.every(p => p.v[top] === null || (p.p[top] >= 0 && p.p[top] <= 100)))
  }
  // Ben's DEV-only categories too: the window is the production sheet's.
  assert.deepStrictEqual(doc.groups.filter(g => g.na).map(g => g.id), ['adv-shooting', 'man-defense', 'team', 'transition', 'half-court', 'adj-factors', 'footprint', 'lonestar'])
  assert.strictEqual(doc.stats.LIFT.na, true)
  assert.ok(!doc.stats.BPM.na)
})

test('playoffs: LIFT for every run, with the model\'s spans; stats their sheet leaves blank aren\'t there', () => {
  const spans = require('../data/lift-spans.json').playoffs
  const { labels, players } = leaderboard('2022-23', { type: 'playoffs' })
  const lebron = players.find(p => p.slug === 'lebron-james')
  assert.strictEqual(lebron.v[labels.indexOf('LIFT')], 5.1)
  // Ben's export: his 3 and 18 years ending in 2023; no 2, as he missed the 2022 playoffs.
  assert.strictEqual(lebron.liftSpans[0], null)
  assert.strictEqual(lebron.liftSpans[1][0], 5.81)
  assert.strictEqual(lebron.liftSpans[16][0], 9.37)
  assert.deepStrictEqual(lebron.liftSpans, spans[2544][2023])
  for (const l of ['DP RAPM', 'CORP', 'mSQ impact']) assert.ok(!labels.includes(l), l)
  for (const l of ['Time of Poss %', 'HC pts/75', 'Trans pts/75']) assert.notStrictEqual(lebron.v[labels.indexOf(l)] ?? null, null, l)
  assert.ok(labels.includes('BPM'))
  const po = buildProfile('lebron-james', { type: 'playoffs' })
  assert.deepStrictEqual(po.seasons.find(s => s.season === '2022-23').liftSpans, lebron.liftSpans)
  assert.strictEqual(buildProfile('lebron-james').seasons.at(-1).liftSpans, undefined)
})

test('a traded player: one row a season, with his numbers by team', () => {
  const board = leaderboard('2025-26')
  assert.strictEqual(new Set(board.players.map(p => p.slug)).size, board.players.length)
  const harden = board.players.find(p => p.slug === 'james-harden')
  assert.deepStrictEqual([harden.team, harden.mp, harden.teams], ['2 TM', 2438, ['LAC', 'CLE']])
  const bpm = board.labels.indexOf('BPM')
  assert.deepStrictEqual(harden.splits.map(s => [s.team, s.gp, s.mp, s.v[bpm]]), [['LAC', 44, 1563, 4], ['CLE', 26, 880, 4.5]])
  assert.ok(harden.splits.every(s => s.p[bpm] > 80 && s.v[board.labels.indexOf('LIFT')] === null))
  assert.ok(board.players.every(p => !p.splits || p.teams.length === p.splits.length))
  const seasons = buildProfile('james-harden').seasons
  assert.deepStrictEqual(seasons.filter(s => s.split).map(s => s.season), seasons.filter(s => s.teams.length > 1).map(s => s.season))
})

test('leaderboard delta: each playoff player\'s playoff value minus his regular-season one, ranked among the changes', () => {
  const d = leaderboardDelta('2024-25')
  const po = leaderboard('2024-25', { type: 'playoffs' })
  const rs = leaderboard('2024-25')
  assert.strictEqual(d.type, 'delta')
  assert.ok(!d.groups.some(g => g.id === 'footprint'))
  // Only playoff players with a regular-season row.
  assert.ok(d.players.length > 0 && d.players.length <= po.players.length)
  assert.ok(d.players.every(p => rs.players.some(r => r.slug === p.slug)))
  const k = d.labels.indexOf('BPM')
  const j = d.players.find(p => p.slug === 'jalen-brunson')
  const pj = po.players.find(p => p.slug === 'jalen-brunson')
  const rj = rs.players.find(p => p.slug === 'jalen-brunson')
  assert.strictEqual(j.v[k], Math.round((pj.v[po.labels.indexOf('BPM')] - rj.v[rs.labels.indexOf('BPM')]) * 1000) / 1000)
  assert.strictEqual(j.mp, pj.mp)
  // The biggest rise in BPM holds the top percentile among the changes; changes are signed.
  const best = [...d.players].filter(p => p.v[k] !== null).sort((a, b) => b.v[k] - a.v[k])[0]
  assert.strictEqual(best.p[k], Math.max(...d.players.map(p => p.p[k] ?? -1)))
  assert.strictEqual(d.stats.BPM.relative, true)
  // A run's 2yr rim defense is set against his single season, and carries no window tag.
  const rim = 'Def FGA <6ft /36'
  const c = d.labels.indexOf(rim)
  assert.strictEqual(d.stats[rim].years, null)
  const jc = rj.v[rs.labels.indexOf(`1yr ${rim}`)]
  assert.ok(jc !== null)
  assert.strictEqual(j.v[c], Math.round((pj.v[po.labels.indexOf(rim)] - jc) * 1000) / 1000)
  assert.ok(!d.labels.some(l => l.startsWith('1yr ')))
})

test('awards: his trophies by season, titles from the teams he finished seasons with', () => {
  const mj = buildProfile('michael-jordan').awards
  assert.strictEqual(mj.mvp.length, 5)
  assert.deepStrictEqual(mj.fmvp, ['1990-91', '1991-92', '1992-93', '1995-96', '1996-97', '1997-98'])
  assert.deepStrictEqual(mj.champion, mj.fmvp)
  // Titles for players who weren't Finals MVP, before and after the site's seasons began.
  assert.deepStrictEqual(buildProfile('robert-horry').awards.champion, ['1993-94', '1994-95', '1999-00', '2000-01', '2001-02', '2004-05', '2006-07'])
  assert.strictEqual(buildProfile('andre-iguodala').awards.champion.length, 4)
  assert.strictEqual(buildProfile('dikembe-mutombo').awards.dpoy.length, 4)
  // Keys in the case's order; none when he has none.
  assert.deepStrictEqual(Object.keys(mj), ['champion', 'fmvp', 'mvp', 'dpoy', 'allnba1', 'allnba2', 'alldef1', 'roy', 'allstar'])
  // All-NBA and All-Defensive by tier: Pippen's 3 / 2 / 2 and 8 / 2.
  const sp = buildProfile('scottie-pippen').awards
  assert.deepStrictEqual([sp.allnba1.length, sp.allnba2.length, sp.allnba3.length, sp.alldef1.length, sp.alldef2.length], [3, 2, 2, 8, 2])
  assert.strictEqual(buildProfile('paul-reed').awards, null)
  // All-Star selections, not games: Edwards was picked in 2024-25 and sat hurt, Edey played
  // there only as a Rising Star, and Davis's ten are there though the old source lost them.
  assert.ok(buildProfile('anthony-edwards').awards.allstar.includes('2024-25'))
  assert.ok(!(buildProfile('zach-edey').awards || {}).allstar)
  assert.strictEqual(buildProfile('anthony-davis').awards.allstar.length, 10)
})

test('season cards: each season but the depth chart\'s own has the team he played most for, its lineups and rotation', () => {
  const p = buildProfile('kevin-durant')
  assert.strictEqual(p.depth.season, '2026-27')
  assert.ok(p.seasons.every(s => s.card), 'every season has a card while the depth chart is next season\'s')
  const bySeason = Object.fromEntries(p.seasons.map(s => [s.season, s.card]))
  const gsw = bySeason['2016-17']
  assert.strictEqual(gsw.team, 'GSW')
  assert.strictEqual(gsw.lineups.season, '2016-17')
  assert.strictEqual(gsw.lineups.team, 'GSW')
  assert.strictEqual(bySeason['2013-14'].team, 'OKC')
  // The rotation's first row is the team's most-used five, PG to C; he's in it, and
  // the rest follow by minutes.
  const rows = gsw.rotation.rows
  assert.deepStrictEqual(rows.map(r => r.pos), ['PG', 'SG', 'SF', 'PF', 'C'])
  assert.ok(rows.some(r => r.players[0].slug === 'kevin-durant'))
  for (const r of rows) {
    assert.ok(r.players.length >= 1 && r.players.length <= 4, r.pos)
    for (let i = 2; i < r.players.length; i++) assert.ok(r.players[i - 1].minutes >= r.players[i].minutes, r.pos)
  }
  // Past seasons rank units in their own season's league pool.
  assert.strictEqual(lineupLeague('regular', '2016-17').season, '2016-17')
  // Each season names the jersey its card shows him in, and so does each teammate.
  assert.strictEqual(p.seasons.find(s => s.season === '2016-17').jersey, 'GSW')
  assert.strictEqual(p.seasons.find(s => s.season === '2013-14').jersey, 'OKC')
  // A season he was traded in names each team's, in the order he played for them.
  assert.deepStrictEqual(p.seasons.find(s => s.season === '2022-23').jerseys, ['BKN', 'PHX'])
  assert.strictEqual(p.seasons.find(s => s.season === '2016-17').jerseys, undefined)
  assert.strictEqual(gsw.lineups.self.jersey, 'GSW')
  assert.ok(gsw.lineups.mates.every(m => m.jersey === 'GSW'))
  assert.strictEqual(typeof p.jerseys, 'object')
  // Playoff runs too, from that postseason's lineups.
  const run = buildProfile('stephen-curry', { type: 'playoffs' }).seasons.find(s => s.season === '2015-16').card
  assert.strictEqual(run.team, 'GSW')
  assert.strictEqual(run.lineups.season, '2015-16')
  // Runs before 2013-14 from pbpstats' lineups: Kobe's 2000-01 Lakers, Shaq at center.
  const lal = buildProfile('kobe-bryant', { type: 'playoffs' }).seasons.find(s => s.season === '2000-01').card
  assert.strictEqual(lal.team, 'LAL')
  assert.strictEqual(lal.rotation.rows[4].players[0].name, 'Shaquille O\'Neal')
})
