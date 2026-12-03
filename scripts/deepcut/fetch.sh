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
women_world List_of_Women%27s_World_Champions_(WWE)
divas List_of_WWE_Divas_Champions
women_orig List_of_WWE_Women%27s_Champions_(1956%E2%80%932010)
whc_old List_of_World_Heavyweight_Champions_(WWE,_2002%E2%80%932013)
tag_world List_of_World_Tag_Team_Champions_(WWE)
tag_wwe List_of_WWE_Tag_Team_Champions
nxt List_of_NXT_Champions
nxt_women List_of_NXT_Women%27s_Champions
nxt_na List_of_NXT_North_American_Champions
cruiser List_of_WWE_Cruiserweight_Champions
hardcore List_of_WWE_Hardcore_Champions
european List_of_WWE_European_Champions
women_tag List_of_WWE_Women%27s_Tag_Team_Champions
andre Andr%C3%A9_the_Giant_Memorial_Trophy
wm_main List_of_WrestleMania_main_events
LIST
