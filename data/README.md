# Offline city index

Source: [GeoNames](https://www.geonames.org/), [cities15000.zip](https://download.geonames.org/export/dump/cities15000.zip) and [admin1CodesASCII.txt](https://download.geonames.org/export/dump/admin1CodesASCII.txt), retrieved 2026-12-19. GeoNames data is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), separately from the MIT-licensed code.

Adaptation: select city identifier, name, ASCII name, country code, administrative region, timezone and population; sort by ID, shard and gzip JSON. 34,298 entries. The source includes major cities and administrative capitals, not every town. No user data is included.

Rebuild with `python scripts/build-cities.py cities15000.zip admin1CodesASCII.txt` from the repository root. Search occurs locally. Only the selected location identifier is sent to Hebcal after permission.
