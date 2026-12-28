// Stat metadata for the player profile, keyed by the labels used in
// design_handoff_player_profile/Player Profile v3.dc.html.

const { loadSheet, regularSeasonKeys } = require('./players')

// A stat label as a file name for the static site ('Pts / 75' -> 'pts-75'). The site's
// copy is in thinking-bball-profile src/lib/static.js; the two must agree.
const statKey = label => label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

// The categories, their names, their order and the stats in each are the file's: the Category
// row of Ben's Format tab, as the latest season was cached (the user's standard, 2026-12-28).
// Nothing is listed here, so a column or a category he adds, moves, renames or drops follows
// by itself. Columns he files under None aren't stats (the 3yr shooting windows; Offensive
// Role rides along with each season, lib/profile.js).
const FORMAT = loadSheet(regularSeasonKeys().pop())

// The site's label for a column where it isn't the column's own name: the label is in the
// site's links, files and definitions.
const LABELS = {
  'AuPM/g': 'AuPM / g',
  'Pts 75': 'Pts / 75',
  // His 2.0 versions; the sheet hides the first ones.
  'ScorVal 2.0': 'ScoreVal',
  'PlayVal 2.0': 'PlayVal',
  'Good:Bad Pass ratio': 'Good:Bad Pass',
  'Drives/36': 'Drives / 36',
  'FD': 'Fouls Drawn',
  'FTA:RimFGA': 'FTA : Rim FGA',
  'FTA 75': 'FTA / 75',
  "Ast'd layup%": 'Rim Assisted%',
  'Corner 3 Share%': 'Corner 3 Share',
  'Midrange rFG%': 'rMidrange FG%',
  'rMid-Range+': 'rMidrange+',
  '2yr Def FGA < 6 per36': 'Def FGA <6ft /36',
  '2yr Def FGA Diff%': 'Def FGA Diff%',
  'pos 2yr DFGA < 6 per36': 'Def FGA <6ft rPos',
  'pos 2yr DFGA Diff%': 'Def FGA Diff rPos',
  'FTOV': 'Forced TOV',
  'Adjusted Matchup Scoring': 'Adj Matchup Scoring',
  'Mates Spacing 100': 'Mates Spacing'
}
const labelOf = column => LABELS[column] || column

// A category's id, in the site's links: its name as a slug, but for two whose links are older.
const IDS = { 'Load & Creation': 'creation', 'Trans': 'transition' }

// [[tabId, tabName, [[label, dailycat column]]]], from a header and its category row.
const tabsOf = (header, category) => {
  const tabs = new Map()
  header.forEach((column, i) => {
    const name = category[i]
    if (!name || name === 'None' || name === 'Category') return
    if (!tabs.has(name)) tabs.set(name, [IDS[name] || statKey(name), name, []])
    tabs.get(name)[2].push([labelOf(column), column])
  })
  return [...tabs.values()]
}
const TABS = tabsOf(FORMAT.header, FORMAT.category)

// 1historical-24 only covers a subset of stats; it fills seasons before the
// first dailycat key (2000-01, backfilled by scripts/backfill-seasons.js).
// "IA Pts/75" is inflation-adjusted, so it is deliberately not mapped to Pts / 75.
const HISTORICAL_COLUMNS = {
  'BPM': 'BPM',
  'OBPM': 'OBPM',
  'AuPM / g': 'AuPM/g',
  'ScoreVal': 'ScoreVal',
  'PlayVal': 'PlayVal',
  'Load': 'Load',
  'rTS%': 'rTS%',
  'Box Creation': 'Box Creation',
  'Passer Rating': 'Passer rating'
}

// League average is 0 by definition for relative stats: these, and any his note says so of.
const RELATIVE = new Set([
  'BPM', 'AuPM / g', 'DP RAPM', 'Off DP RAPM', 'Def DP RAPM', 'rTrans TS%', 'rHC TS%',
  'Rim Impact', 'Rim Protection Footprint', 'Net On', 'Net On/Off', 'rTS%', 'rOS%', 'ScoreVal',
  'PlayVal', 'Team Net', 'Team Off', 'Team Def', 'OBPM', 'Def FGA Diff%',
  'ORTG On/Off', 'DRTG On/Off', 'rMidrange FG%', 'Layup Ast%', 'Matchup Scoring',
  'Adj Matchup Scoring', 'Def FGA <6ft rPos', 'Def FGA Diff rPos',
  ...FORMAT.header.filter(c => /0 = average/.test(FORMAT.glossy[c])).map(labelOf)
])

// The columns his Sort row marks ASC, by which the pull ranks percentiles.
const LOWER_BETTER = new Set(FORMAT.header.filter(c => FORMAT.sorty[c] === 'ASC').map(labelOf))

// A scale with no better end (1 is a point guard, 5 a center; his age): shown plain, not in
// percentile colors.
const NEUTRAL = new Set(['Primary Matchup', 'Age'])

// Added up over several seasons, not averaged: each season's CORP is title odds of its own.
const ADDED = new Set(['CORP'])

const ALL_STATS = TABS.flatMap(([tab, , rows]) =>
  rows.map(([label, column]) => ({ tab, label, column }))
)

// The sheet's tracking stats over a rolling window name it in their column
// ("3yr Pullup 3%", "2yr Def FGA < 6 per36"): the number of seasons, else null. The
// playoff sheet's same columns cover that playoff run only.
const yearsOf = column => Number((/^(\d)yr /.exec(column || '') || [])[1]) || null

// The stats compared on the Last 30 Days card (scripts/recent-shift.js), its playoffs
// counterpart (playoffs vs regular season) and the career view, as [label, column].
const SHIFT_STATS = [['BPM', 'BPM'], ['AuPM / g', 'AuPM/g'], ['Load', 'Load'], ['rTS%', 'rTS%'], ['Net On', 'Net On'], ['Time of Poss %', 'Time of Poss %']]
  .filter(([l]) => ALL_STATS.some(s => s.label === l))

module.exports = { tabsOf, TABS, ADDED, HISTORICAL_COLUMNS, RELATIVE, LOWER_BETTER, NEUTRAL, ALL_STATS, statKey, yearsOf, SHIFT_STATS }
