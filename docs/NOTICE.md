# Sky Dot companion credits

This phone companion for Kode Dot derives its catalog and observing workflow from [Artyom Beilis’s AstroHopper](https://github.com/artyom-beilis/skyhopper/tree/5883b73b9607886d2c25007804838a65a588d138), © 2021–2025 Artyom Beilis. See the [original credits](licenses/AstroHopper.md). The companion and telescope icon are licensed under [GPL version 3](LICENSE). Catalog data retains its original terms.

## Catalog

The offline catalog contains 9,761 entries in Sky Dot index order. Coordinates use decimal degrees. The port corrects signed declinations between −1° and 0°, extends search aliases and HIP identifiers, and restores M40 and M73 from OpenNGC. No tutorial images or third-party artwork are bundled.

- Mattia Verga's [OpenNGC](https://github.com/mattiaverga/OpenNGC/tree/46694d5825efe9c569c5e137c57a7fba634a9144) supplies the NGC/IC and supplemental entries. These adapted data are under [CC BY-SA 4.0](licenses/OpenNGC.txt). See the [original credits and data sources](licenses/OpenNGC.md).
- The object sizes in `sizes.js` are adapted from OpenNGC at the same commit, under [CC BY-SA 4.0](licenses/OpenNGC.txt). `tools/sizes.py` takes the diameter of a circle with each object's area from the major and minor axes, or the major axis alone, in arcminutes rounded to 0.1.
- Eleanor Lutz's [Western Constellations Atlas of Space](https://github.com/eleanorlutz/western_constellations_atlas_of_space/tree/f5258e29499a357ce132dacd312e46d9acf98f88) supplies David Nash's [HYG v3 star database](https://github.com/astronexus/HYG-Database) and [Stellarium](https://github.com/Stellarium/stellarium) western asterisms. See the [atlas references and data terms](https://github.com/eleanorlutz/western_constellations_atlas_of_space/blob/f5258e29499a357ce132dacd312e46d9acf98f88/README.md#license). Lutz's own data files are under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).

## Planets, Moon and events

Positions of the Moon and planets, eclipses, constellations and other events are calculated with [Astronomy Engine 2.1.19](https://github.com/cosinekitty/astronomy/tree/v2.1.19), © 2019–2023 Don Cross, under the MIT license included at the top of `astronomy.browser.min.js`. The file is unmodified. Meteor shower dates, rates and radiants are from the [IMO Meteor Shower Calendar 2027](https://imo.net/files/meteor-shower/cal2027.pdf).

## Interactive map

The optional site picker uses [Leaflet 1.9.4](https://leafletjs.com/), distributed under its [BSD 2-Clause license](leaflet/LICENSE). Online map tiles are © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). They are requested only when the map is open and are excluded from the offline application bundle.

Sky brightness estimates and the **Light pollution** layer use files from the separate sky-dot-light data repository, derived from Falchi F. et al. (2016), Supplement to: The New World Atlas of Artificial Night Sky Brightness, GFZ Data Services, https://doi.org/10.5880/GFZ.1.4.2016.001, [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) (data year 2015, resampled and quantised). The tiles are hosted separately from this application, are not covered by its GPL license and are not part of its offline bundle. The browser keeps the tiles it has used, up to 60, for offline use. Noncommercial use only, under the data's license.

## 3D mount preview

The local viewer uses [Three.js r180](https://github.com/mrdoob/three.js/tree/r180) under the [MIT license](three/LICENSE). The assembly is drawn from example dimensions and user measurements. The device is a schematic model. The printed tray uses the same triangle mesh as the STL export.

## Phone handoff

The offline QR encoder is [qrcode-generator 2.0.4](https://github.com/kazuhikoarase/qrcode-generator), copyright © 2009 Kazuhiko Arase, distributed under the [MIT license](licenses/qrcode.txt).

The local network client in `dot-host.js` comes from [Dot Host](https://github.com/LuisMars/dot_host) by LuisMars, GPL-3.0-or-later. Sky Dot uses it under GPL version 3.

## Offline city search

The city names, regions and approximate coordinates in `cities.json` come from [GeoNames](https://www.geonames.org/), [cities15000 and admin1CodesASCII](https://download.geonames.org/export/dump/), downloaded 25 December 2026 under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Sky Dot combines fields, sorts by population and rounds coordinates to 0.01°. City centers are approximate. The data comes without warranty.
