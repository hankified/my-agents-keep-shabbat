"""Rebuild the offline GeoNames index from cities15000.zip and admin1CodesASCII.txt."""
import gzip, json, pathlib, sys, zipfile
root = pathlib.Path(__file__).resolve().parents[1] / "data"
regions = {p[0]: p[1] for line in pathlib.Path(sys.argv[2]).read_text().splitlines() if len(p := line.split("\t")) >= 2}
with zipfile.ZipFile(sys.argv[1]) as z:
    rows = [line.split("\t") for line in z.read("cities15000.txt").decode().splitlines()]
cities = sorted([[p[0],p[1],p[2],p[8],regions.get(p[8]+"."+p[10],p[10]),p[17],int(p[14])] for p in rows if p[17]], key=lambda p: int(p[0]))
root.mkdir(exist_ok=True)
for file in root.glob("cities-*.json.gz"): file.unlink()
for i in range(0,len(cities),2000):
    (root / f"cities-{i//2000:02}.json.gz").write_bytes(gzip.compress(json.dumps(cities[i:i+2000],ensure_ascii=False,separators=(",",":")).encode(),mtime=0))
print(f"{len(cities)} cities")
