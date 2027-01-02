const test = require('node:test')
const assert = require('node:assert')
const { statusOn } = require('../scripts/sheets-ready')

const head = ['date', 'word', 'text', 'details']
test("the sheets are ready once the nightly check has today's line, OK or not", () => {
  const ok = [head, ['2027-01-02', 'OK', 'Our nightly: OK', '']]
  assert.equal(statusOn(ok, '2027-01-02'), '')
  assert.equal(statusOn(ok, '2027-01-03'), null)
  assert.equal(statusOn([head, ['2027-01-02', 'FAILED', 'LIFT\ndid not run']], '2027-01-02'), 'FAILED: LIFT did not run')
  assert.equal(statusOn(undefined, '2027-01-02'), null)
})
