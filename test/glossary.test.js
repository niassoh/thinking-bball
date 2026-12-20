const { test } = require('node:test')
const assert = require('node:assert')
const { glossaryDoc } = require('../lib/glossary')

test('the glossary: every category\'s stats, and no 1-for-1 shooting record', () => {
  const d = glossaryDoc()
  assert.deepStrictEqual(d.groups.map(g => g.id).slice(0, 2), ['impact', 'creation'])
  for (const g of d.groups) for (const l of g.stats) assert.ok(d.stats[l], l)
  // A shooting percentage's record needs its shots in the top half too (Ibaka's 100% on
  // wide-open 3s was one make).
  assert.ok(d.stats['Wide Open 3%'].record.v < 70)
  assert.ok(d.stats['FT%'].record.v < 100)
  // The five best runs of each length, best first, each with a face to show.
  assert.deepStrictEqual(d.peaks, [3, 5, 7])
  for (const n of d.peaks) {
    const runs = d.stats.LIFT.runs[n]
    assert.strictEqual(runs.length, 5)
    assert.ok(runs[0].v >= runs[4].v)
    assert.ok(runs.every(r => 'headshot' in r))
  }
})

test('the carryover pairs: two seasons in a row, both with the minutes, each stat\'s two values', () => {
  const { carryoverDoc } = require('../lib/glossary')
  const d = carryoverDoc()
  assert.deepStrictEqual(d.stats, ['LIFT', 'Off LIFT', 'Def LIFT', 'BPM'])
  assert.ok(d.pairs.every(p => p.length === 4 + 2 * d.stats.length && p[2] >= d.minMinutes && p[3] >= d.minMinutes && p[1] + 1 < d.seasons.length))
  // Ben's example: Durant's LIFT from 2008-09 (about -1) to 2009-10 (about +5).
  const kd = d.players.findIndex(([slug]) => slug === 'kevin-durant')
  const pair = d.pairs.find(p => p[0] === kd && d.seasons[p[1]] === '2008-09')
  assert.ok(pair[4] < 0 && pair[5] > 4, `${pair[4]} -> ${pair[5]}`)
})
