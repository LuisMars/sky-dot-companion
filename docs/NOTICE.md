# Sky Dot companion credits

This phone companion for Kode Dot derives its catalog and observing workflow from [Artyom Beilis’s AstroHopper](https://github.com/artyom-beilis/skyhopper/tree/5883b73b9607886d2c25007804838a65a588d138), © 2021–2025 Artyom Beilis. See the [original credits](licenses/AstroHopper.md). The companion and telescope icon are licensed under [GPL version 3](LICENSE). Catalog data retains its original terms.

## Catalog

The offline catalog contains 9,761 entries in Sky Dot index order. Coordinates use decimal degrees. The port corrects signed declinations between −1° and 0°, extends search aliases and HIP identifiers, and restores M40 and M73 from OpenNGC. No tutorial images or third-party artwork are bundled.

- Mattia Verga's [OpenNGC](https://github.com/mattiaverga/OpenNGC/tree/46694d5825efe9c569c5e137c57a7fba634a9144) supplies the NGC/IC and supplemental entries. These adapted data are under [CC BY-SA 4.0](licenses/OpenNGC.txt). See the [original credits and data sources](licenses/OpenNGC.md).
- Eleanor Lutz's [Western Constellations Atlas of Space](https://github.com/eleanorlutz/western_constellations_atlas_of_space/tree/f5258e29499a357ce132dacd312e46d9acf98f88) supplies David Nash's [HYG v3 star database](https://github.com/astronexus/HYG-Database) and [Stellarium](https://github.com/Stellarium/stellarium) western asterisms. See the [atlas references and data terms](https://github.com/eleanorlutz/western_constellations_atlas_of_space/blob/f5258e29499a357ce132dacd312e46d9acf98f88/README.md#license). Lutz's own data files are under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).

## Interactive map

The optional site picker uses [Leaflet 1.9.4](https://leafletjs.com/), distributed under its [BSD 2-Clause license](leaflet/LICENSE). Online map tiles are © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). They are requested only when the map is open and are excluded from the offline application bundle.
