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
    ['BPM', 'BPM'],
    ['Net On', 'Net On'],
    ['Net On/Off', 'Net On/Off'],
    ['AuPM', 'AuPM'],
    ['AuPM / g', 'AuPM/g'],
    ['LIFT', 'LIFT'],
    ['Off LIFT', 'Off LIFT'],
    ['Def LIFT', 'Def LIFT'],
    ['Lineup LIFT', 'Lineup LIFT'],
    ['Weak Lineup LIFT', 'Weak Lineup LIFT'],
    ['Strong Lineup LIFT', 'Strong Lineup LIFT']
  ]],
  ['fit', 'Fit', [
    ['Contender Fit', 'Contender Fit'],
    ['Lottery Fit', 'Lottery Fit'],
    ['Port', 'Port'],
    ['Ceiling-raising', 'Ceiling-raising'],
    ['Floor-raising', 'Floor-raising'],
    ['MESH O', 'MESH O'],
    ['MESH D', 'MESH D'],
    ['MESH value', 'MESH value'],
    ['MESH team fit', 'MESH team fit'],
    ['MESH on team', 'MESH on team'],
    ['Star Fit', 'Star Fit'],
    ['Best Star Partner Fit', 'Best Star Partner Fit'],
    ['Best Role-Player Partner Fit', 'Best Role-Player Partner Fit']
  ]],
  ['creation', 'Load & Creation', [
    ['Load', 'Load'],
    ['Box Creation', 'Box Creation'],
    ['Passer Rating', 'Passer Rating'],
    ['cTOV%', 'cTOV%'],
    ['Time of Poss %', 'Time of Poss %'],
    ['Layup Ast%', 'Layup Ast%'],
    ['% of 2s Assisted', '% of 2s assisted'],
    ['% of 3s Assisted', '% of 3s assisted'],
    ['Off-Ball Scoring%', 'Off-Ball Scoring%'],
    ['Movement Scoring%', 'Movement Scoring%'],
    ['Load capacity', 'Load capacity']
  ]],
  ['offense', 'Offense', [
    ['OBPM', 'OBPM'],
    ['Pts / 75', 'Pts 75'],
    ['rTS%', 'rTS%'],
    ['ORTG On', 'ORTG On'],
    ['rOS%', 'rOS%'],
    ['Good:Bad Pass', 'Good:Bad Pass ratio'],
    ['Handle TOV%', 'Handle TOV%'],
    ['Non-Pass TOV%', 'Non-Pass TOV%'],
    ['ORTG Off', 'ORTG Off'],
    ['ORTG On/Off', 'ORTG On/Off'],
    // His 2.0 versions; the sheet hides the first ones.
    ['ScoreVal', 'ScorVal 2.0'],
    ['PlayVal', 'PlayVal 2.0'],
    ['SQ created', 'SQ created'],
    ['Gravity (perimeter)', 'Gravity (perimeter)'],
    ['ORB Val', 'ORB Val'],
    ['Little Things', 'Little Things']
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
    ['Rim Assisted%', 'AtRimPctAssisted']
  ]],
  ['shooting', 'Shooting', [
    ['Midrange FGA', 'Midrange FGA'],
    ['Midrange FG%', 'Midrange FG%'],
    ['FT%', 'FT%'],
    ['Corner 3 Share', 'Corner 3 Share%'],
    ['3P%', '3P%'],
    ['rMidrange FG%', 'Midrange rFG%'],
    // One season's; the 3yr windows are among his uncategorized columns.
    ['Wide Open 3s/36', 'Wide Open 3s/36'],
    ['Wide Open 3%', 'Wide Open 3%'],
    ['Pullup 3s/36', 'Pullup 3s/36'],
    ['Pullup 3%', 'Pullup 3%'],
    ['C&S 3s/36', 'C&S 3s/36'],
    ['C&S 3%', 'C&S 3%'],
    ['Late-clock share', 'Late-clock share'],
    ['Late-clock shot making', 'Late-clock shot making']
  ]],
  ['adv-shooting', 'Adv Shooting', [
    ['eSQ', 'eSQ'],
    ['Shot making', 'Shot making'],
    ['rShooting+', 'rShooting+'],
    ['Shooting+ fixed', 'Shooting+ fixed'],
    ['Outside+', 'Outside+'],
    ['Outside+ fixed', 'Outside+ fixed'],
    ['Mid-Range+', 'Mid-Range+'],
    ['Mid-Range+ fixed', 'Mid-Range+ fixed']
  ]],
  ['defense', 'Defense', [
    ['Def FGA <6ft /36', '2yr Def FGA < 6 per36'],
    ['Def FGA Diff%', '2yr Def FGA Diff%'],
    ['Forced TOV', 'FTOV'],
    ['DRTG On', 'DRTG On'],
    ['DRTG Off', 'DRTG Off'],
    ['Def FGA <6ft rPos', '2yr DFGA / 36 rPos'],
    ['Def FGA Diff rPos', '2yr Diff rPos'],
    ['DRTG On/Off', 'DRTG On/Off'],
    ['On-Ball D', 'On-Ball D'],
    ['Help D', 'Help D'],
    ['DRB Val', 'DRB Val'],
    ['Other D', 'Other D'],
    ['D On-ball vs pos', 'D On-ball vs pos'],
    ['D Help vs pos', 'D Help vs pos'],
    // Written in from the lineups (lib/profile.js rimDefense), not the sheet's.
    ['rRim2FT', 'rRim2FT'],
    ['Rim2FT', 'Rim2FT']
  ]],
  ['man-defense', 'Man Defense', [
    ['Positions Guarded', 'Positions Guarded'],
    ['Primary Matchup', 'Primary Matchup'],
    ['Opp Load', 'Opp Load'],
    ['Matchup Scoring', 'Matchup Scoring'],
    ['Adj Matchup Scoring', 'Adjusted Matchup Scoring'],
    ['Matchup BPM', 'Matchup BPM']
  ]],
  ['team', 'Team', [
    ['Team Net', 'Team Net'],
    ['Team Off', 'Team Off'],
    ['Team Def', 'Team Def'],
    ['Position', 'Position'],
    ['Mates Spacing', 'Mates Spacing 100']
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
  'BPM', 'AuPM', 'AuPM / g', 'Net On', 'Net On/Off', 'rTS%', 'rOS%', 'ScoreVal',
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

// Scales with no better end (1 is a point guard, 5 a center): shown plain, not in
// percentile colors.
const NEUTRAL = new Set(['Position', 'Primary Matchup'])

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
