# Player Profile — data pipeline runbook

Every artifact behind `/api/profile/:slug` is produced by a script in this repo
and can be regenerated at any time. Changes to these pulls are recorded in
`docs/data-pull-audit.md`.

## Setup

`.env` (gitignored) holds credentials; scripts load it with `--env-file-if-exists`.

| Variable | Used by | Required |
|---|---|---|
| `KAGGLE_USERNAME`, `KAGGLE_KEY` | `pull:bio` (height/position) | optional; without it, height/position for active players fall back to ESPN |
| `OPENAI_API_KEY` | portrait generation | only for portraits |

## Steps (run in this order)

| Step | Command | Reads | Writes |
|---|---|---|---|
| Season stats | `node scripts/backfill-seasons.js 2026-27` (the season being played), `node sheets-teamcat.js --season=2026-27`, `node playoffs.js`. The team sheet is Ben's TBNet Team stats DEV (`11JdznMRAicSvnMW2aMeDoTK9SpkSseoj7HPTmiaAi0w`, its `Format` tab, one season at a time). Past team seasons (1996-97 to 2025-26, audit #247, #249): `node sheets-teamcat.js --season=<YYYY-YY> --csv=<Ben's export of Format over every season>`, one season at a time | stats Google Sheets | `data/cached-data.json` (`dailycat-<YY>`, `teamcat-<YY>`, `dailycat-playoffs-<YY>`) |
| Lineups (on/off, best five and trio, teammates with/apart; the shot map's possessions) | `npm run pull:lineups` | pbpstats lineup totals per team, split by date so no request hits pbpstats' 500-row cap, and kept in chunks split at traded players' stints and the Last 30 Days' start | `data/lineups/<TEAM>.json`, `data/lineup-players.json` (names of players without a bio). A unit's net is ORTG − DRTG from its lineups' points (`lib/lineups.js` `sum`); a past regular season reads `data/seasons/<s>/lineups` or, without one, `data/footprint/<s>/lineups`, whose lineups carry points (audit #235). The Team board's units view: `api/units/<season>/<TEAM>.json` (`lib/profile.js` `unitsDoc`); its role combos: `api/roles/<season>/<TEAM>.json` (`rolesDoc`: every five, packed, ~11 MB over all seasons, with each player's Offensive Role and LIFT) |
| Player ids, teams, height, position | `npm run pull:bio` | site_Data `index_master.csv` / `modern_index.csv`, Kaggle `common_player_info.csv`, ESPN (active players only); for a rookie site_Data doesn't list yet, the id from `data/lineup-players.json` | `data/bio.json`, `data/bio-review.json`, raw copies in `data/sources/` |
| Tracking stats (Drives, Time of Poss %, 3yr Pull-up/C&S/Wide Open, 2yr Def < 6 ft) | `npm run pull:tracking` | site_Data per-season NBA tracking files (GitHub) | `data/tracking.json` (replaces the sheet's tracking columns in profiles; see `docs/tracking-data-audit.md`) |
| Last 5 games + WOWY | `npm run pull:games` | pbpstats game logs and game list; WOWY summed from the lineup pull's files | `data/gamelog/<slug>.json`, `data/wowy/<slug>.json` |
| Static site export (after any pull) | `npm run export:static -- --out ../thinking-bball-profile/public` | everything above, through `lib/profile.js` | the site's API documents and 100/400px headshots as files, for GitHub Pages (see `docs/daily-pipeline-requirements.md`) |
| Shot profile shift | `npm run pull:shots` | ESPN play-by-play (finished games cached in `data/cache/espn/`) | `data/shotshift/<slug>.json`, `data/shotshift-review.json`; each window's possessions are summed from the lineup files at export (`lib/profile.js` `possIn`), and for the map's league view the season's every player's (`leaguePossIn`) |
| Core-stat shift (last 30 days vs rest), and the last 30 days' rows for the Leaderboard | `npm run pull:recent` | live stats sheet with a date window (`Instructions!E13:F13`) | `data/recent-shift.json`, `data/recent-window.json` |
| Playoffs mode (per-player playoff pulls) | the game log, lineup and shot pulls with `--playoffs` | the same sources, playoffs only | `data/playoffs/{gamelog,wowy,lineups,shots}/`; profiles for playoffs mode come from the playoff sheet's `dailycat-playoffs-<YY>` (`buildProfile(slug, { type: 'playoffs' })`, `/api/playoffs/...`) |
| Depth chart + injuries | `npm run pull:depth` | ESPN depth charts, rosters, injury report | `data/depth/<TEAM>.json`, `data/depth/_index.json`, `data/depth/_review.json` |

All per-game pulls use the latest season that has games (the previous season
during the offseason) and cover every player in the latest season pull.
Files are only rewritten when their content changes.

The API assembles profiles on request (`lib/profile.js`) from `data/`, so no
build step is needed after a pull.

### The date window on the stats sheet

`scripts/recent-shift.js` adds a date window to the live stats sheet: `Instructions!E13:F13`
(blank = normal season behaviour), a `FromDate/ToDate` clause in `'RS PBP'!A2`, and a
window-scaled minutes floor in `'League data'!E1`. It fills the window, waits for
`Format` to settle, reads it, and **always clears E13:F13** afterwards. Original
formulas are in `data/sheet-formula-backup.json`; `node scripts/recent-shift.js --restore`
puts them back. Don't run it at the same time as the season pull or the nightly run
(`.github/workflows/nightly.yml`), since they drive the same sheet.

## Review files

- `data/bio-review.json`: players that couldn't be matched or are missing
  fields. Fix name changes by adding to `NAME_ALIASES` in `scripts/build-bio.js`.
- `data/shotshift-review.json`: ESPN shooters not matched to a profile; mostly
  players below the season pull's minutes floor.
- `data/depth/_review.json`: injured players not on any depth chart.

## Definitions

- **Categories:** Ben's file defines them: their names, their order and the stats in each are the Category row of his Format tab, as the latest season was cached (`lib/stats.js` `TABS`); a column under None isn't shown. Which stats are better low (his Sort row's ASC) and which are 0 for an average player (his notes) come from the file too. Only the site's own labels for some columns (`LABELS`) are kept by hand. A regular-season export has no Category row: `scripts/import-format-csv.js` reads it from his sheet.
- **CORP** adds up over several seasons (`lib/stats.js` `ADDED`, `sum` in the documents); every other stat is averaged.
- **League average:** minutes-weighted mean over the season's pool; 0 for relative stats (`lib/stats.js` `RELATIVE`).
- **Seasons:** profiles and the Leaderboard start at 1996-97 (`lib/profile.js` `FIRST_SEASON`, the play-by-play archive's first season), every one a season tab (`dailycat-97`…`dailycat-27`): Ben's export of his DEV sheet's Format tab for all of them (`scripts/import-format-csv.js <csv>`, audit #241; 1996-97 to 2025-26 again from his reworked export, audit #248: each row read into the sheet's columns by name, a column he has renamed since read under its old name), the season being played then pulled from DEV each day (all of them again on 2026-12-28, audit #254). A player traded that season has his combined row and, apart, one per team (`stints`; no LIFT or role). Playoff LIFT over 2, 3, … years is `data/lift-spans.json` (`scripts/import-lift-spans.js`; none yet for the regular season, whose spans average his seasons by minutes). Before that import 1996-97 to 1999-00 came from the historical tab (`1historical-24`: 9 stats, about 175 players a season); `lib/profile.js` still reads it for a season before the first `dailycat` key, though none is now, and with it the box-score fill: the 318 player-seasons over 800 minutes the tab leaves out get its BPM, rTS%, Load, Box Creation, Passer Rating, ScoreVal and PlayVal worked out from Basketball-Reference's lines (`data/history/box-stats.json`, `scripts/box-stats.js`; `lib/historical.js`, the daily sheet's formulas), not OBPM or AuPM/g, which don't reproduce the tab's, nor 1998-99's ScoreVal and PlayVal (audit #209); the season lists them in `derived` and `unsourced`. Playoff runs start at 2000-01 (`FIRST_PLAYOFF_SEASON`): the playoff sheet's pulls (`dailycat-playoffs-01`…`-26`, `scripts/backfill-seasons.js --playoffs`). Its pulls of 1996-97 to 1999-00 (pbpstats has them, short some games) come back with rTS% as raw TS% and are held back (`data/sources/cache-review/playoffs-97-13.json`, audit #146).
- **Re-pulling past seasons:** pull to a review file (`scripts/backfill-seasons.js --out=<file> [--sheet=<a copy>]`), compare it with the cached keys, then swap it in with `scripts/swap-backfill.js <file>`, never straight into the cache. The swap takes only the on/off columns (`FRESH` in the script: Net On, Net On/Off, AuPM, AuPM/g, ORTG On, DRTG On) from the new pull for a player the cache already has, and keeps his every other cached column; a player the cache lacks takes the pull's whole row, and every percentile is ranked again over the merged rows (the user's call, 2026-11-07: the re-pull is for on/off and AuPM, the rest stands as cached). A column a future re-pull is meant to refresh joins `FRESH`.
- **Percentiles:** the sheet's `perc*` columns for the season tabs. Historical-tab seasons are ranked within the season among players with ≥ 800 MP.
- **Age:** the sheet's `Age` column ("age today" at pull time), shifted to the latest pull date. Season age counts back one year per season.
- **Rise score:** playoff BPM minus regular-season BPM over the seasons that have both.
- **Shift window:** the last 30 days of the season (ending on its last game) vs. everything before (`lib/window.js`).
- **Shot zones:** the 14 regions of the half-court map (`lib/zones.js`, matching the UI geometry in thinking-bball-profile `src/lib/court.js`); ESPN coordinates are whole feet, converted with `x = (espnX − 25) × 10`, `y = espnY × 10`.
