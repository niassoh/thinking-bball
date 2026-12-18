const { test } = require('node:test')
const assert = require('node:assert')
const { decompress } = require('compress-json')
const { toCache } = require('../scripts/backfill-seasons')

test('a pull keeps its glossary notes whole while its values lose their %', () => {
  const json = decompress(toCache({ values: [
    ['Category', 'Creation'],
    ['Glossary', '%of time a player is on ball, within 1-2%'],
    ['Sort', ''],
    ['Rounding', '0'],
    ['Player', 'Time of Poss %'],
    ['A', '14.3%']
  ] }))
  assert.strictEqual(json.glossy['Time of Poss %'], '%of time a player is on ball, within 1-2%')
  assert.strictEqual(json.values[2][1], '14.3')
})
