// Stat metadata for the player profile, keyed by the labels used in
// design_handoff_player_profile/Player Profile v3.dc.html.

// [tabId, tabName, [[label, dailycat column | null, isNew]]]. The columns Ben's sheet shows
// (his Format tab, set by its 'Format checklist': 2026-12 DEV build), in his categories and
// his order; a stat the site already had keeps its label. The tabs run in families (value;
// offense; defense; team), which the site's tab bars set apart. His uncategorized columns
// (the 3yr shooting windows, Offensive Role) and Age (the site works out its own) aren't
// stats here; Offensive Role rides along with each season (lib/profile.js).
const TABS = [
  ['impact', 'Impact', [
    ['LIFT', 'LIFT'],
    ['Off LIFT', 'Off LIFT'],
    ['Def LIFT', 'Def LIFT'],
    ['Lineup LIFT', 'Lineup LIFT'],
    ['Net On', 'Net On'],
    ['Net On/Off', 'Net On/Off'],
    ['BPM', 'BPM'],
    ['AuPM / g', 'AuPM/g'],
    ['DP RAPM', 'DP RAPM'],
    ['Off DP RAPM', 'Off DP RAPM'],
    ['Def DP RAPM', 'Def DP RAPM'],
    ['Off-ball gravity', 'Off-ball gravity']
  ]],
  ['creation', 'Load & Creation', [
    ['Load', 'Load'],
    ['Load capacity', 'Load capacity'],
    ['Time of Poss %', 'Time of Poss %'],
    ['Box Creation', 'Box Creation'],
    ['Passer Rating', 'Passer Rating'],
    ['Layup Ast%', 'Layup Ast%'],
    ['cTOV%', 'cTOV%'],
    ['Off-Ball Scoring%', 'Off-Ball Scoring%'],
    ['Movement Scoring%', 'Movement Scoring%']
  ]],
  ['offense', 'Offense', [
    ['Pts / 75', 'Pts 75'],
    ['rTS%', 'rTS%'],
    ['rOS%', 'rOS%'],
    ['OBPM', 'OBPM'],
    ['ORTG On/Off', 'ORTG On/Off'],
    ['ORTG On', 'ORTG On'],
    ['ORTG Off', 'ORTG Off'],
    // His 2.0 versions; the sheet hides the first ones.
    ['ScoreVal', 'ScorVal 2.0'],
    ['PlayVal', 'PlayVal 2.0'],
    ['ORB Val', 'ORB Val'],
    ['Handle TOV%', 'Handle TOV%'],
    ['Non-Pass TOV%', 'Non-Pass TOV%'],
    ['Good:Bad Pass', 'Good:Bad Pass ratio']
  ]],
  ['rim', 'Rim', [
    ['Drives / 36', 'Drives/36'],
    ['Drives TS%', 'Drives TS%'],
    ['Rim FGA', 'Rim FGA'],
    ['Rim FG%', 'Rim FG%'],
    ['Rim+FT TSA%', 'Rim+FT TSA%'],
    ['Fouls Drawn', 'FD'],
    ['FTA : Rim FGA', 'FTA:RimFGA'],
    ['FTA / 75', 'FTA 75'],
    // His AtRimPctAssisted, renamed (2026-12).
    ['Rim Assisted%', "Ast'd layup%"],
    ['Rim Scoring Footprint', 'Rim Scoring Footprint']
  ]],
  ['shooting', 'Shooting', [
    ['FT%', 'FT%'],
    ['3P%', '3P%'],
    ['Corner 3 Share', 'Corner 3 Share%'],
    ['Midrange FGA', 'Midrange FGA'],
    ['Midrange FG%', 'Midrange FG%'],
    ['rMidrange FG%', 'Midrange rFG%'],
    // One season's; the 3yr windows are among his uncategorized columns.
    ['Wide Open 3s/36', 'Wide Open 3s/36'],
    ['Wide Open 3%', 'Wide Open 3%'],
    ['Pullup 3s/36', 'Pullup 3s/36'],
    ['Pullup 3%', 'Pullup 3%'],
    ['C&S 3s/36', 'C&S 3s/36'],
    ['C&S 3%', 'C&S 3%']
  ]],
  // His 2026-12 names: the plain ones absolute (100 an average rotation player since 2014,
  // his "fixed" before), the r ones relative to that season (his plain ones before), so the
  // site's Outside+ is now the absolute one.
  ['adv-shooting', 'Adv Shooting', [
    ['Shooting+', 'Shooting+'],
    ['rShooting+', 'rShooting+'],
    ['Outside+', 'Outside+'],
    ['rOutside+', 'rOutside+'],
    ['Midrange+', 'Midrange+'],
    ['rMidrange+', 'rMid-Range+'],
    ['eSQ', 'eSQ'],
    ['Shot making', 'Shot making'],
    ['Late-clock share', 'Late-clock share'],
    ['Late-clock shot making', 'Late-clock shot making']
  ]],
  ['defense', 'Defense', [
    ['Def FGA <6ft /36', '2yr Def FGA < 6 per36'],
    ['Def FGA Diff%', '2yr Def FGA Diff%'],
    // His 2yr rPos columns, renamed (2026-12).
    ['Def FGA <6ft rPos', 'pos 2yr DFGA < 6 per36'],
    ['Def FGA Diff rPos', 'pos 2yr DFGA Diff%'],
    ['Forced TOV', 'FTOV'],
    ['DRTG On/Off', 'DRTG On/Off'],
    ['DRTG On', 'DRTG On'],
    ['DRTG Off', 'DRTG Off'],
    ['On-Ball D', 'On-Ball D'],
    ['Help D', 'Help D'],
    ['DRB Val', 'DRB Val'],
    ['D On-ball vs pos', 'D On-ball vs pos'],
    ['D Help vs pos', 'D Help vs pos'],
    ['Rim Protection Footprint', 'Rim Protection Footprint'],
    // Written in from the lineups (lib/profile.js rimDefense), not the sheet's.
    ['rRim2FT', 'rRim2FT'],
    ['Rim2FT', 'Rim2FT']
  ]],
  ['man-defense', 'Man Defense', [
    ['Primary Matchup', 'Primary Matchup'],
    ['Positions Guarded', 'Positions Guarded'],
    ['Opp Load', 'Opp Load'],
    ['Matchup BPM', 'Matchup BPM'],
    ['Matchup Scoring', 'Matchup Scoring'],
    ['Adj Matchup Scoring', 'Adjusted Matchup Scoring']
  ]],
  ['team', 'Team', [
    ['Team Net', 'Team Net'],
    ['Team Off', 'Team Off'],
    ['Team Def', 'Team Def'],
    ['Mates Spacing', 'Mates Spacing 100']
  ]],
  ['transition', 'Transition', [
    ['Trans % of pts', 'Trans % of pts'],
    ['Trans pts/75', 'Trans pts/75'],
    ['Trans TS%', 'Trans TS%'],
    ['rTrans TS%', 'rTrans TS%'],
    ['Trans ast/75', 'Trans ast/75'],
    ['Trans TOV/75', 'Trans TOV/75'],
    ['Trans FTA/75', 'Trans FTA/75'],
    ['Trans rim att/75', 'Trans rim att/75'],
    ['Trans rim FG ast%', 'Trans rim FG ast%'],
    ['Trans 3PA/75', 'Trans 3PA/75']
  ]],
  ['half-court', 'Half-court', [
    ['HC pts/75', 'HC pts/75'],
    ['HC TS%', 'HC TS%'],
    ['rHC TS%', 'rHC TS%'],
    ['HC ast/75', 'HC ast/75'],
    ['HC TOV/75', 'HC TOV/75'],
    ['HC FTA/75', 'HC FTA/75'],
    ['HC rim att/75', 'HC rim att/75'],
    ['HC 3PA/75', 'HC 3PA/75'],
    ['HC load', 'HC load'],
    ['HC passer rating', 'HC passer rating']
  ]]
]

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

// League average is 0 by definition for relative stats.
const RELATIVE = new Set([
  'BPM', 'AuPM / g', 'DP RAPM', 'Off DP RAPM', 'Def DP RAPM', 'rTrans TS%', 'rHC TS%',
  'Rim Scoring Footprint', 'Rim Protection Footprint', 'Net On', 'Net On/Off', 'rTS%', 'rOS%', 'ScoreVal',
  'PlayVal', 'Team Net', 'Team Off', 'Team Def', 'OBPM', 'Def FGA Diff%', 'rRim2FT',
  'ORTG On/Off', 'DRTG On/Off', 'rMidrange FG%', 'Layup Ast%', 'Matchup Scoring',
  'Adj Matchup Scoring', 'Def FGA <6ft rPos', 'Def FGA Diff rPos'
])

// With the sheet's: its Sort row's ASC, by which the pull ranks percentiles (and any DRTG).
const LOWER_BETTER = new Set([
  'DRTG On', 'cTOV%', 'Handle TOV%', 'Non-Pass TOV%', 'Def FGA Diff%', 'Team Def', 'rRim2FT',
  'Rim2FT', 'DRTG Off', 'DRTG On/Off', 'Matchup Scoring', 'Adj Matchup Scoring',
  'Def FGA Diff rPos', 'FTA / 75', 'Mates Spacing'
])

// A scale with no better end (1 is a point guard, 5 a center): shown plain, not in
// percentile colors.
const NEUTRAL = new Set(['Primary Matchup'])

const ALL_STATS = TABS.flatMap(([tab, , rows]) =>
  rows.map(([label, column, isNew]) => ({ tab, label, column, isNew: !!isNew }))
)

// A stat label as a file name for the static site ('Pts / 75' -> 'pts-75'). The site's
// copy is in thinking-bball-profile src/lib/static.js; the two must agree.
const statKey = label => label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

// The sheet's tracking stats over a rolling window name it in their column
// ("3yr Pullup 3%", "2yr Def FGA < 6 per36"): the number of seasons, else null. The
// playoff sheet's same columns cover that playoff run only.
const yearsOf = column => Number((/^(\d)yr /.exec(column || '') || [])[1]) || null

// The stats compared on the Last 30 Days card (scripts/recent-shift.js), its playoffs
// counterpart (playoffs vs regular season) and the career view, as [label, column].
const SHIFT_STATS = [['BPM', 'BPM'], ['AuPM / g', 'AuPM/g'], ['Load', 'Load'], ['rTS%', 'rTS%'], ['Net On', 'Net On'], ['Time of Poss %', 'Time of Poss %']]

module.exports = { TABS, HISTORICAL_COLUMNS, RELATIVE, LOWER_BETTER, NEUTRAL, ALL_STATS, statKey, yearsOf, SHIFT_STATS }
