#!/usr/bin/env python3
"""Refresh the bundled Anime-Lists TVDB ids; no runtime third-party requests."""
import collections
import json
from pathlib import Path
import urllib.request
import xml.etree.ElementTree as ET

REVISION = "1923512762886da335e2ca39adfa19e624f76a5e"
URL = f"https://raw.githubusercontent.com/Anime-Lists/anime-lists/{REVISION}/anime-list-full.xml"
root = ET.fromstring(urllib.request.urlopen(URL).read())
regular = collections.defaultdict(list)
for anime in root:
    tvdb = anime.get("tvdbid", "")
    season = anime.get("defaulttvdbseason", "0")
    if tvdb.isdigit() and (season == "a" or season.isdigit() and int(season) > 0):
        regular[int(tvdb)].append(season)

# `a` explicitly means absolute numbering. A single regular AniDB entry is also a
# candidate, but the client must still verify Sonarr has multiple regular seasons.
# Movies/OVAs mapped to season 0 don't turn one run into a multi-run series.
ids = sorted(tvdb for tvdb, seasons in regular.items() if "a" in seasons or seasons == ["1"])
target = Path(__file__).resolve().parents[1] / "src/lib/continuous-anime.json"
target.write_text(json.dumps({"source": URL, "tvdbIds": ids}, indent=2) + "\n")
print(f"Wrote {len(ids)} candidate TVDB ids to {target}")
