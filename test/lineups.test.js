const test = require('node:test')
const assert = require('node:assert')
const { lineupProfile, teamUnits, league, poolFloor, pickRange, rankAmong, possessions, shareFrom, POOL_MAX } = require('../lib/lineups')

const L = (ids, minutes, poss, plusMinus) => ({ ids: ids.split(''), seconds: minutes * 60, offPoss: poss, defPoss: poss, plusMinus })
const FLOORS = { 2: 100, 3: 250, 4: 100, 5: 100 }
const RANGES = { 2: [50, 1200], 3: [50, 800], 4: [50, 400], 5: [50, 150] }
const LINEUPS = [
  L('ABCDE', 120, 100, 20), // +20.0
  L('ABCFG', 30, 30, -6), // -20.0
  L('AFGHI', 300, 50, 0), // 0.0
  L('BCDEF', 60, 40, -4) // without A: -10.0
]

// With points (t[0] scored, o[0] allowed), net is ORTG − DRTG, which differs from
// plus-minus per average possession when offense and defense possessions do.
const P = (ids, minutes, offPoss, defPoss, scored, allowed) => ({ ids: ids.split(''), seconds: minutes * 60, offPoss, defPoss, plusMinus: scored - allowed, t: [scored], o: [allowed] })

test('lineups: with points, net is ORTG less DRTG, not plus-minus per possession', () => {
  // 110 on 100 offensive possessions, 105 allowed on 95 defensive: 110.0 − 110.5 = −0.5,
  // where plus-minus per possession reads +5 / 97.5 = +5.1.
  const p = lineupProfile([P('ABCDE', 48, 100, 95, 110, 105)], 'A', FLOORS, RANGES)
  assert.deepStrictEqual(p.on, { minutes: 48, poss: 98, net: -0.5, ortg: 110, drtg: 110.5 })
})

test('lineups: a group without points for every lineup keeps plus-minus per possession', () => {
  const p = lineupProfile([P('ABCDE', 48, 100, 95, 110, 105), L('ABFGH', 12, 20, 2)], 'A', FLOORS, RANGES)
  assert.deepStrictEqual(p.on, { minutes: 60, poss: 118, net: 6 }) // +7 over 117.5
})

test('lineups: on/off sum the lineups he is and is not in', () => {
  const p = lineupProfile(LINEUPS, 'A', FLOORS, RANGES)
  assert.deepStrictEqual(p.on, { minutes: 450, poss: 180, net: 7.8 })
  assert.deepStrictEqual(p.off, { minutes: 60, poss: 40, net: -10 })
})

test('lineups: most-used five with its share, best five over the minutes floor', () => {
  const p = lineupProfile(LINEUPS, 'A', FLOORS, RANGES)
  assert.deepStrictEqual(p.units[5].mostUsed, { ids: ['F', 'G', 'H', 'I'], minutes: 300, poss: 50, net: 0, share: 67 })
  // ABCDE (+20, 120 min) beats AFGHI (0); ABCFG (-20) is under the floor anyway.
  assert.deepStrictEqual(p.units[5].best.ids, ['B', 'C', 'D', 'E'])
  assert.strictEqual(p.units[5].best.net, 20)
})

test('lineups: trios sum every five they appear in and need the minutes floor', () => {
  const p = lineupProfile(LINEUPS, 'A', FLOORS, RANGES)
  // A+B+C plays 150 min (under 250); A+F+G plays 330 min across two fives at -7.5;
  // the other trios from AFGHI play 300 min at 0.0, so one of those is best.
  assert.strictEqual(p.units[3].best.minutes, 300)
  assert.strictEqual(p.units[3].best.net, 0)
  assert.ok(!(p.units[3].best.ids.includes('F') && p.units[3].best.ids.includes('G')))
  assert.deepStrictEqual(p.units[3].mostUsed, { ids: ['F', 'G'], minutes: 330, poss: 80, net: -7.5, share: 73 })
})

test('lineups: pairs and four-man units the same way', () => {
  const p = lineupProfile(LINEUPS, 'A', FLOORS, RANGES)
  // Pairs: A+D and A+E play only ABCDE (120 min, +20), the best over 100 min; A+F the most.
  assert.deepStrictEqual(p.units[2].best, { ids: ['D'], minutes: 120, poss: 100, net: 20 })
  assert.deepStrictEqual(p.units[2].mostUsed, { ids: ['F'], minutes: 330, poss: 80, net: -7.5, share: 73 })
  // Four-man: the ABCDE ones (+20, 120 min) beat the AFGHI ones (0, 300 min).
  assert.deepStrictEqual(p.units[4].best.ids, ['B', 'C', 'D'])
  assert.deepStrictEqual(p.units[4].mostUsed.ids, ['F', 'G', 'H'])
  assert.strictEqual(p.units[4].mostUsed.share, 67)
})

test('lineups: options are every unit over the lowest pickable minimum, best first', () => {
  const p = lineupProfile(LINEUPS, 'A', FLOORS, RANGES)
  // Trios down to 100 min: the ten from ABCDE/ABCFG/AFGHI that clear it, best net first.
  const o = p.units[3].options
  assert.ok(o.every(u => u.minutes >= 100))
  assert.ok(o.every((u, i) => i === 0 || o[i - 1].net >= u.net))
  // At the default floor (250), the first option over it is the best unit.
  assert.deepStrictEqual(o.find(u => u.minutes >= FLOORS[3]), p.units[3].best)
})

test('lineups: teammates by shared minutes, together and apart', () => {
  const p = lineupProfile(LINEUPS, 'A', FLOORS, RANGES)
  assert.deepStrictEqual(p.mates.map(m => m.id), ['F', 'G', 'H', 'I', 'B'])
  const f = p.mates[0]
  assert.deepStrictEqual(f.together, { minutes: 330, poss: 80, net: -7.5 })
  assert.deepStrictEqual(f.apart, { minutes: 120, poss: 100, net: 20 })
})

test('lineups: a player in no lineup has no profile', () => {
  assert.strictEqual(lineupProfile(LINEUPS, 'Z', FLOORS, RANGES), null)
})

test('lineups: the minutes floor lets about the pool size of units through', () => {
  const minutes = [900, 700, 640, 560, 555, 300, 120]
  // The 4th most-played unit has 560 min, rounded down to 550, so 555 clears it too.
  assert.strictEqual(poolFloor(minutes, { pool: 4, step: 50 }), 550)
  assert.strictEqual(minutes.filter(m => m >= poolFloor(minutes, { pool: 4, step: 50 })).length, 5)
  // A finer step: the 6th most-played has 300 min, the 7th 120 → a 10-min step gives 120.
  assert.strictEqual(poolFloor(minutes, { pool: 7, step: 10 }), 120)
  // Fewer units than the pool: the least-played sets it, never under one step.
  assert.strictEqual(poolFloor([30, 10], { pool: 4, step: 50 }), 50)
})

test('lineups: league units over the floors, ranked by net, for every size', () => {
  const lg = league([{ team: 'T', lineups: LINEUPS }])
  // Fewer than 100 fives, so the least-played (ABCFG, 30 min) sets the floor: all four.
  assert.strictEqual(lg.floors[5], 30)
  assert.deepStrictEqual(lg.nets[5], [20, 0, -10, -20])
  for (const k of [2, 3, 4, 5]) assert.ok(lg.nets[k].length > 0 && lg.nets[k].every((n, i) => i === 0 || lg.nets[k][i - 1] >= n), k)
  assert.deepStrictEqual(rankAmong(lg.nets[5], { minutes: 300, net: 0 }, lg.floors[5]), { rank: 2, of: 4 })
  assert.strictEqual(rankAmong(lg.nets[5], { minutes: 20, net: -20 }, lg.floors[5]), null)
  // The pool behind any pickable minimum: every five over 50 min as [minutes, net, ids, team].
  assert.deepStrictEqual(lg.pool[5].map(([m]) => m).sort((a, b) => b - a), [300, 120, 60])
  assert.deepStrictEqual(lg.pool[5].find(([m]) => m === 120).slice(1), [20, ['A', 'B', 'C', 'D', 'E'], 'T'])
  assert.deepStrictEqual(lg.ranges[5], [50, 150])
})

test('lineups: the lowest pickable minimum leaves at most POOL_MAX units, on a 50-minute step', () => {
  // 600 units: 10, 20, ... 6000 minutes. The 501st most-played has 1000, so 1050 is the
  // lowest step over it, which leaves 495.
  const minutes = Array.from({ length: 600 }, (_, i) => (i + 1) * 10)
  const [lo, hi] = pickRange(minutes, 2)
  assert.strictEqual(lo, 1050)
  assert.ok(minutes.filter(m => m >= lo).length <= POOL_MAX && minutes.filter(m => m >= lo - 50).length > POOL_MAX)
  assert.strictEqual(hi, 1200)
  // Few units: the lowest is one step. A lowest above the size's highest lifts the highest.
  assert.deepStrictEqual(pickRange([30, 10], 5), [50, 150])
  assert.deepStrictEqual(pickRange(minutes, 5), [1050, 1050])
})

test('lineups: a team\'s most-played unit of each size, and its best over the floor with its rank', () => {
  const u = teamUnits(LINEUPS, { ...FLOORS, 3: 1000 }, { 2: [30, 10, 0], 3: [], 4: [], 5: [20, 0] })
  // AFGHI is the most-played five; ABCDE (+20, 120 min) the best over the 100-minute floor.
  assert.deepStrictEqual(u[5].mostUsed.ids, ['A', 'F', 'G', 'H', 'I'])
  assert.deepStrictEqual(u[5].best.ids, ['A', 'B', 'C', 'D', 'E'])
  assert.deepStrictEqual(u[5].best.rank, { rank: 1, of: 2 })
  // No trio clears a 1000-minute floor: no best, and the most-played one has no rank.
  assert.strictEqual(u[3].best, null)
  assert.strictEqual(u[3].mostUsed.rank, null)
})

test('lineups: a player\'s possessions sum his lineups across teams, on either side of a date', () => {
  // A traded player (A) in two teams' files; a chunked file splits at the Last 30 Days' start.
  const docs = [
    { lineups: [L('ABCDE', 10, 20, 0), L('FGHIJ', 10, 30, 0)] },
    { chunks: [{ from: '2025-01-01', to: '2025-02-28', lineups: [L('AKLMN', 10, 40, 0)] }, { from: '2025-03-01', to: '2025-04-10', lineups: [L('AKLMN', 5, 6, 0), { ...L('KLMNO', 5, 8, 0), defPoss: 10 }] }] }
  ]
  assert.strictEqual(possessions(docs).get('A'), 66)
  assert.strictEqual(possessions(docs).get('O'), 9)
  const recent = possessions(docs.slice(1), c => c.from >= '2025-03-01')
  assert.strictEqual(recent.get('A'), 6)
  assert.strictEqual(possessions(docs.slice(1), c => c.to < '2025-03-01').get('A'), 40)
  assert.strictEqual(recent.has('F'), false)
})

test('lineups: a chunk across the date counts on each side by its days there', () => {
  const c = { from: '2025-03-01', to: '2025-03-10', lineups: [L('ABCDE', 10, 40, 0)] }
  assert.strictEqual(shareFrom(c, '2025-03-01'), 1)
  assert.strictEqual(shareFrom(c, '2025-03-11'), 0)
  assert.strictEqual(shareFrom(c, '2025-03-10'), 0.1)
  assert.strictEqual(possessions([{ chunks: [c] }], x => shareFrom(x, '2025-03-04')).get('A'), 28)
})
