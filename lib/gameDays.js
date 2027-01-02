// Every player's line in every regular-season game, from pbpstats a day at a time: one call
// covers everyone who played that day, where a player's own game log is a call each (300 a
// morning, 22 to 40+ minutes). Kept in data/game-days/<season>/<date>.json, so a morning asks
// only for the new day, the last few (a stat correction) and any whose games changed.
const fs = require('fs')
const path = require('path')

const DIR = path.join(__dirname, '..', 'data', 'game-days')
const FIELDS = ['nbaId', 'team', 'pts', 'reb', 'ast', 'ts']
const RECHECK = 3

const linesOf = rows => rows.map(r => [r.EntityId, r.TeamAbbreviation, r.Points || 0, r.Rebounds || 0, r.Assists || 0, r.TsPct ?? null])

// games: pbpstats' games -> [date, [game ids]], oldest first.
const daysOf = games => {
  const days = {}
  for (const g of games) (days[g.Date] = days[g.Date] || []).push(g.GameId)
  return Object.entries(days).map(([d, ids]) => [d, ids.sort()]).sort(([a], [b]) => a.localeCompare(b))
}

// Brings the season's files up to date and returns { date: lines }. fetchDay(date) gives
// pbpstats' rows for a day; a day it has no lines for yet, for games it lists, is an error.
const update = async (season, games, fetchDay, dir = DIR) => {
  const days = daysOf(games)
  const out = {}
  fs.mkdirSync(path.join(dir, season), { recursive: true })
  for (const [i, [date, ids]] of days.entries()) {
    const file = path.join(dir, season, `${date}.json`)
    const saved = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null
    if (saved && i < days.length - RECHECK && saved.games.join() === ids.join()) {
      out[date] = saved.players
      continue
    }
    const players = linesOf(await fetchDay(date))
    const teams = new Set(players.map(p => p[1]))
    if (teams.size < 2 * ids.length) throw new Error(`${date}: lines for ${teams.size} teams in ${ids.length} games`)
    fs.writeFileSync(file, JSON.stringify({ games: ids, fields: FIELDS, players }) + '\n')
    out[date] = players
  }
  return out
}

// { nbaId: his games, oldest first } in the shape of pbpstats' own game logs.
const gameLogs = (games, days) => {
  const gameOf = {}
  for (const g of games) {
    gameOf[`${g.Date} ${g.HomeTeamAbbreviation}`] = [g.GameId, g.AwayTeamAbbreviation]
    gameOf[`${g.Date} ${g.AwayTeamAbbreviation}`] = [g.GameId, g.HomeTeamAbbreviation]
  }
  const logs = {}
  for (const date of Object.keys(days).sort()) {
    for (const [nbaId, team, pts, reb, ast, ts] of days[date]) {
      const [GameId, Opponent] = gameOf[`${date} ${team}`]
      ;(logs[nbaId] = logs[nbaId] || []).push({ GameId, Date: date, Team: team, Opponent, Points: pts, Rebounds: reb, Assists: ast, TsPct: ts })
    }
  }
  return logs
}

module.exports = { update, gameLogs }
