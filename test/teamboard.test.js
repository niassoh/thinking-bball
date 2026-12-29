const test = require('node:test')
const assert = require('node:assert')
const { boardOf, teamboard } = require('../lib/teamboard')

const sheet = {
  values: [
    ['Tm', 'ORTG', 'DRTG', 'Pace', 'ORTG last month', 'Opp 3p', 'Trans share', 'Trans share', 'Def PnR PPC', 'Health Score', 'percORTG'],
    ['Category', 'Overview', 'Overview', 'Offense', 'Last Month', 'Defense', 'Offense', 'Defense', 'Def Playtype', 'Health', ''],
    ['OKC', '118.9', '107.0', '99.6', '', '36', '15', '13', '0.91', '91.4', '0.97'],
    ['DET', '117.0', '109.5', '101.2', '', '34', '17', '14', '0.95', '80.2', '0.90'],
    ['WAS', '108.1', '121.0', '102.0', '', '38', '13', '18', '1.02', '60.0', '0.00']
  ],
  glossy: { ORTG: 'Points scored per 100 possessions' },
  rounding: { 'Health Score': '0', ORTG: '' }
}

test('teamboard: the sheet as a board, by its categories, ranked among the teams', () => {
  const b = boardOf(sheet, '2025-26')
  // A column no team has (last month) and the perc* copies are left out; a name the sheet
  // gives twice takes its category's first letters the second time.
  assert.deepStrictEqual(b.labels, ['ORTG', 'DRTG', 'Pace', 'Opp 3p', 'Trans share', 'Def Trans share', 'Def PnR PPC', 'Health Score'])
  assert.deepStrictEqual(b.groups.map(g => [g.name, g.stats]), [['Overview', ['ORTG', 'DRTG']], ['Offense', ['Pace', 'Trans share']], ['Defense', ['Opp 3p', 'Def Trans share']], ['Def Playtype', ['Def PnR PPC']], ['Health', ['Health Score']]])
  assert.deepStrictEqual(b.groups[3].id, 'def-playtype')
  assert.deepStrictEqual(b.stats.DRTG, { dec: 1, lowerBetter: true, neutral: false, desc: null })
  assert.strictEqual(b.stats.Pace.neutral, true)
  assert.strictEqual(b.stats['Trans share'].neutral, true)
  assert.strictEqual(b.stats['Def Trans share'].neutral, true)
  assert.strictEqual(b.stats['Def PnR PPC'].lowerBetter, true)
  // A win pace isn't a style, and one the sheet leaves unformatted shows one decimal.
  assert.deepStrictEqual(boardOf({ values: [['Tm', 'Adjusted Win Pace', 'OPace'], ['Category', 'Overview', 'Offense'], ['OKC', '46.26685839', '13.6']] }, '2025-26').stats['Adjusted Win Pace'], { dec: 1, lowerBetter: false, neutral: false, desc: null })
  // Decimals as the Rounding row gives them, else as the values have them.
  assert.strictEqual(b.stats['Health Score'].dec, 0)
  assert.strictEqual(b.stats['Def PnR PPC'].dec, 2)
  assert.strictEqual(b.stats.ORTG.desc, 'Points scored per 100 possessions')
  // The league: the average of the teams.
  assert.strictEqual(b.league.ORTG, (118.9 + 117 + 108.1) / 3)
  assert.strictEqual(b.league['Opp 3p'], 36)
  const okc = b.teams.find(t => t.team === 'OKC')
  assert.deepStrictEqual(okc.v, [118.9, 107, 99.6, 36, 15, 13, 0.91, 91.4])
  // Best of three in ORTG and (lower) DRTG; Opp 3p and the points a play allowed lower is better too.
  assert.deepStrictEqual([okc.p[0], okc.p[1], okc.p[3], okc.p[6]], [67, 67, 33, 67])
  assert.strictEqual(okc.name, 'Thunder')
  assert.strictEqual(b.teams.length, 3)
})

test('teamboard: the playoffs have their own board, sixteen teams a season', () => {
  const po = teamboard('2025-26', 'playoffs')
  assert.strictEqual(po.teams.length, 16)
  assert.ok(po.labels.includes('Playoff SRS'))
  assert.strictEqual(teamboard('2025-26').teams.length, 30)
  assert.ok(!teamboard('2025-26').labels.includes('Playoff SRS'))
})
