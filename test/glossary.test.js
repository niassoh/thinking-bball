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
