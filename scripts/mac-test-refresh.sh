#!/bin/zsh
# The test site's daily data (https://niassoh.github.io/tbball-test/): brings master's nightly
# data into this branch, pulls the season being played through Ben's DEV sheet (DEV_SHEET:
# the regular season's every column comes from it here) and his team sheet (sheets-teamcat.js's
# own), and redeploys the test site, once a day. launchd
# (com.thinkingbball.test) runs it with --auto every 5 minutes from 5:40 to 11 am Pacific: it
# starts once the nightly's data is on master and Ben's own nightly has filled both sheets
# (scripts/sheets-ready.js), and exits otherwise. A production run still going doesn't hold it
# up: that one drives other sheets. 11 am runs it regardless, unless it's done: the fallback
# for a late nightly, and the second try after a failure. A Mac asleep runs it on waking.
# Without --auto it runs now. It doesn't run the nightly itself: a second run would read the stats and
# team sheets and NBA.com twice a day. The data cache merges key by key
# (scripts/merge-cache.js: master's season being played, this branch's backfilled past
# seasons, which this branch keeps); the game logs and WOWY files take master's; the audit
# log keeps both sides' rows. Any other conflict
# stops it, with an alert.
set -u
cd "${0:A:h}/.."
SITE_REF=team-units
BRANCH=claude-copy-backfill
DEV_SHEET=1pAtEMUpYzhsaHt5uzHcEOO1BXsWSvdIs1BAbf5Tyruk
TEAM_SHEET=11JdznMRAicSvnMW2aMeDoTK9SpkSseoj7HPTmiaAi0w # sheets-teamcat.js's default
SEASON=2026-27
# Git's own credential manager can wait on a login window no one sees; gh's token never does.
export GIT_TERMINAL_PROMPT=0 GIT_CONFIG_COUNT=2
export GIT_CONFIG_KEY_0=credential.helper GIT_CONFIG_VALUE_0=
export GIT_CONFIG_KEY_1=credential.helper GIT_CONFIG_VALUE_1='!gh auth git-credential'

STAMP=$(git rev-parse --absolute-git-dir)/test-refresh # the last day it was tried, or done
TODAY=$(date +%F)
last=$(cat $STAMP 2>/dev/null)
if [[ "${1:-}" == --auto ]]; then
  [[ $last == "$TODAY done" ]] && exit 0
  if (( $(date +%H) < 11 )); then
    [[ $last == "$TODAY tried" ]] && exit 0
    git fetch -q origin master || exit 0
    [[ -n "$(git log -1 --since=midnight --grep='^Data: nightly' --format=%h origin/master)" ]] || exit 0
    node scripts/sheets-ready.js $DEV_SHEET $TEAM_SHEET > /dev/null 2>&1 || exit 0
  fi
fi
print "$TODAY tried" > $STAMP
TMP=$(mktemp -d)
trap '(( $? )) || print "$TODAY done" > $STAMP; rm -rf $TMP' EXIT

print "== $(date) (test refresh)"
fail() {
  print "FAILED: $1"
  osascript -e "display notification \"$1\" with title \"thinking-bball test\" sound name \"Basso\""
  [[ -n "${NTFY_TOPIC:-}" ]] && curl -s -m 20 -H 'Title: thinking-bball test' -d "$1" "https://ntfy.sh/$NTFY_TOPIC" > /dev/null
  exit 1
}
# The sheets are read whatever this says (a first read at 11 am, or one by hand, can be before
# they're filled), but whoever is relying on the site hears that they aren't all new.
warn() {
  print "WARNING: $1"
  osascript -e "display notification \"$1\" with title \"thinking-bball test\""
  [[ -n "${NTFY_TOPIC:-}" ]] && curl -s -m 20 -H 'Title: thinking-bball test' -d "$1" "https://ntfy.sh/$NTFY_TOPIC" > /dev/null
}
if ! sheets=$(node scripts/sheets-ready.js $DEV_SHEET $TEAM_SHEET); then
  warn "test refresh: Ben's sheets aren't filled for today yet, so the site may show yesterday's stats"
elif [[ -n "$sheets" ]]; then
  warn "test refresh: Ben's nightly says ${sheets//\"/}"
fi

[[ "$(git branch --show-current)" == $BRANCH ]] || fail "test refresh: $PWD isn't on $BRANCH"
[[ -z "$(git status --porcelain --untracked-files=no)" ]] || fail "test refresh: $BRANCH has uncommitted changes, skipped"
git fetch -q origin || fail "test refresh: fetch failed"
git merge -q --ff-only origin/$BRANCH || fail "test refresh: $BRANCH and origin's have diverged"
if ! git merge-base --is-ancestor origin/master HEAD; then
  msg="Merge master: the nightly data through $(git log -1 --format=%cs origin/master)"
  if ! git merge -q --no-edit -m "$msg" origin/master; then
    for f in ${(f)"$(git diff --name-only --diff-filter=U)"}; do
      # Pulled each day by the nightly, on master: its copy is the newer (one added on both
      # sides has no base to read).
      if [[ $f == data/(gamelog|wowy)/* ]]; then
        git checkout -q --theirs -- $f && git add $f && continue
        git merge --abort; fail "test refresh: can't take master's $f"
      fi
      git show :1:$f > $TMP/base && git show :2:$f > $TMP/ours && git show :3:$f > $TMP/theirs || { git merge --abort; fail "test refresh: can't read $f's sides" }
      case $f in
        data/cached-data.json) node scripts/merge-cache.js $TMP/base $TMP/ours $TMP/theirs || { git merge --abort; fail "test refresh: the data cache conflicts (see the log)" } ;;
        docs/data-pull-audit.md) git merge-file --union $TMP/ours $TMP/base $TMP/theirs ;;
        *) git merge --abort; fail "test refresh: merge conflict in $f" ;;
      esac
      cp $TMP/ours $f && git add $f
    done
    git commit -q --no-edit || fail "test refresh: the merge didn't commit"
  fi
  print "$msg"
fi

# The season being played, through the DEV sheet (it writes Instructions!A13 there and
# restores it); a failed pull keeps yesterday's and still deploys master's other data.
if node scripts/backfill-seasons.js --sheet=$DEV_SHEET $SEASON; then
  git add data/cached-data.json
  git diff --cached --quiet || git commit -q -m "Data: $SEASON from the DEV sheet $(date +%F)"
else
  osascript -e "display notification \"test refresh: the DEV sheet pull failed, yesterday's $SEASON kept\" with title \"thinking-bball test\""
fi
# Its team stats through Ben's team sheet (it writes Instructions!A13 there and restores it).
# A pull that fails outright keeps yesterday's; one that comes back short still caches, with
# the short columns kept from yesterday, so whatever it cached is committed either way.
node sheets-teamcat.js --season=$SEASON || osascript -e "display notification \"test refresh: the team sheet pull failed or came back short\" with title \"thinking-bball test\""
git add data/cached-data.json
git diff --cached --quiet || git commit -q -m "Data: $SEASON from the team sheet $(date +%F)"
# (A second try still deploys: the first may have pushed and failed after.)
if [[ -z "$(git log origin/$BRANCH..HEAD)" && $last != "$TODAY tried" ]]; then
  print "nothing new"
  exit 0
fi

git push -q origin HEAD:$BRANCH || fail "test refresh: push failed"
gh workflow run deploy.yml -R niassoh/tbball-test -f site_ref=$SITE_REF -f backend_ref=$BRANCH || fail "test refresh: the deploy didn't start"
print "test deploy started ($SITE_REF + $BRANCH)"
