# SPDX-License-Identifier: GPL-3.0-only
"""Build the offline search file from GeoNames cities15000.zip and admin1CodesASCII.txt."""
from pathlib import Path
import csv
import io
import json
import sys
import zipfile

source = Path(sys.argv[1])
with (source / 'admin1CodesASCII.txt').open(encoding='utf-8') as regions:
    states = {row[0]:row[1] for row in csv.reader(regions, delimiter='\t', quoting=csv.QUOTE_NONE)}
with zipfile.ZipFile(source / 'cities15000.zip') as archive, archive.open('cities15000.txt') as cities:
    rows = csv.reader(io.TextIOWrapper(cities, encoding='utf-8'), delimiter='\t', quoting=csv.QUOTE_NONE)
    data = []
    for row in rows:
        name, ascii_name, country = row[1], row[2], row[8]
        state = states.get(country+'.'+row[10], '')
        data.append((int(row[14]), [name, country, state if state != name else '',
                     round(float(row[4])*100), round(float(row[5])*100),
                     ascii_name if name != ascii_name else '']))
data.sort(key=lambda city:-city[0])
target = Path(__file__).resolve().parents[1] / 'docs' / 'cities.json'
target.write_text(json.dumps([row for _,row in data],ensure_ascii=False,separators=(',',':'))+'\n', encoding='utf-8')
print(len(data), 'places')
