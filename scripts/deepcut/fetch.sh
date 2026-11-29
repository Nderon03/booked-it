#!/usr/bin/env bash
# Downloads the Wikipedia articles DEEP CUT's answers come from (the normal, cached article HTML).
# Polite: a pause between pages, retries with back-off, skips pages already downloaded.
# scripts/deepcut/fetch.sh <outDir>
set -uo pipefail
OUT="$1"; mkdir -p "$OUT"
UA="BookedItDeepCut/0.1 (fan trivia game; answer lists from championship histories)"
while read -r key page; do
  f="$OUT/$key.html"
  if [ -s "$f" ] && grep -q 'wikitable' "$f"; then echo "$key cached"; continue; fi
  for wait in 3 20 60; do
    sleep "$wait"
    code=$(curl -s -L -m 60 -A "$UA" -o "$f" -w '%{http_code}' "https://en.wikipedia.org/wiki/${page}")
    if [ "$code" = "200" ] && grep -q 'wikitable' "$f"; then echo "$key ok $(wc -c < "$f") bytes"; break; fi
    echo "$key retry (HTTP $code)"
  done
done <<'LIST'
wwe_champ List_of_WWE_Champions
whc List_of_World_Heavyweight_Champions_(WWE)
ic List_of_WWE_Intercontinental_Champions
us List_of_WWE_United_States_Champions
women List_of_WWE_Women%27s_Champions
rumble Royal_Rumble_match
mitb List_of_Money_in_the_Bank_ladder_matches
kotr King_of_the_Ring
hof WWE_Hall_of_Fame
LIST
