const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { update, gameLogs } = require('../lib/gameDays')

const game = (GameId, Date, HomeTeamAbbreviation, AwayTeamAbbreviation) => ({ GameId, Date, HomeTeamAbbreviation, AwayTeamAbbreviation })
const row = (EntityId, TeamAbbreviation, Points) => ({ EntityId, TeamAbbreviation, Points, TsPct: 0.5 })
// Game ids don't run in date order.
const games = [game('9', '2026-12-01', 'BOS', 'NYK'), ...['02', '03', '04', '05'].map(d => game(d, `2026-12-${d}`, 'NYK', 'BOS'))]

test('a day is asked for once, but for the last few and any whose games changed', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'game-days-'))
  const asked = []
  const fetchDay = async d => { asked.push(d.slice(-2)); return [row('7', 'BOS', 20), row('8', 'NYK')] }
  const days = await update('2026-27', games, fetchDay, dir)
  assert.deepEqual(asked.splice(0), ['01', '02', '03', '04', '05'])
  assert.deepEqual(await update('2026-27', games, fetchDay, dir), days)
  assert.deepEqual(asked.splice(0), ['03', '04', '05'])
  // A game made up, or added late, on an old day that doesn't have its lines yet.
  await assert.rejects(update('2026-27', [...games, game('10', '2026-12-01', 'LAL', 'DEN')], fetchDay, dir), /2 teams in 2 games/)
  fs.rmSync(dir, { recursive: true })

  const logs = gameLogs(games, days)
  assert.deepEqual(logs[7].map(g => g.GameId), ['9', '02', '03', '04', '05'])
  assert.deepEqual(logs[8][0], { GameId: '9', Date: '2026-12-01', Team: 'NYK', Opponent: 'BOS', Points: 0, Rebounds: 0, Assists: 0, TsPct: 0.5 })
})
