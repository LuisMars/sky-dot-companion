# Sky Dot companion

[Open Sky Dot on your phone](https://luismars.github.io/sky-dot-companion/)

Build a telescope observing plan using a catalog of 9,761 entries. The companion works in a browser and can send your site, time, list, target and equipment to Sky Dot on Kode Dot. It opens in daylight colors. Tap **Night** for a red display. The browser remembers that choice on this device. System dialogs may still be bright.

## Connect your Kode Dot

1. Use Chrome on Android with Bluetooth enabled. Pair your own trusted phone in KodeOS settings. Pairing grants console access. On the Kode Dot, open Sky Dot and choose **Menu → Phone**. Keep **Ready to receive** open.
2. On the phone, tap **Use my location** or enter decimal coordinates. Tap **Send site and time**, choose your Kode Dot and check the values on its screen. Choose **Apply** within a minute. Sending time resets alignment, so do this before aligning.
3. Choose **Plan → Set date and observing hours** on your phone. The clock at the top shows live UTC. Scheduled hours use the phone’s local time zone. Add objects from **Sky** or open suggestions in **Observing lists**. Altitudes are approximate. Check darkness, local obstructions and Moon position separately.
4. Save the list on the phone for later. Use **Send to Kode Dot** to merge the selected data. The Kode Dot appends new objects up to a total of 32. Existing favorites keep their positions. To follow the exact phone order without changing alignment, select **Aim → Send [object] only** after setup. Reopen **Menu → Phone** for each transfer.

Wait for **Ready offline** before leaving network coverage. Reopen this same URL and set your observing site each time. The cached app works without a hotspot. If your browser lacks Web Bluetooth, use manual site entry on the Kode Dot. See [Web Bluetooth availability](https://developer.mozilla.org/en-US/docs/Web/API/Web_Bluetooth_API).

## Plan for another observing site

1. On **Site**, tap **Pick on map**. Zoom in until **Use this site** becomes available. Tap the destination or slide the map under the crosshair. Check the coordinates before confirming. Opening the online map requests tiles from OpenStreetMap for the area in view, starting at your selected site if you have one. The map works without phone location access.
2. You can also paste decimal coordinates or a full Google Maps, Apple Maps or OpenStreetMap link and tap **Set**. The browser reads the coordinates locally. Check whether the result says **Map pin** or **Map center**. A short link such as `maps.app.goo.gl` hides the coordinates. Open it in Maps and [hold a spot to copy its coordinates](https://support.google.com/maps/answer/18539?hl=en&co=GENIE.Platform%3DAndroid).
3. Open **Save a site** or **Saved sites**, name it and tap **Save**. Only this step stores the site name and coordinates in this browser, rounded to the Kode Dot’s 0.01° resolution. Use **Saved sites → Use** to switch places, including offline. A reload starts with no site selected. Use **Delete** to remove a saved site.
4. Open **Plan** and set the observing hours in the phone’s time zone. The chart and suggestions use the selected site. Map links, pins and saved sites leave **Site** unchecked in the plan transfer. To set the Kode Dot when you arrive, use **Send site and time** before alignment.

Map tiles require internet. Saved sites, full links containing coordinates and manual entry work offline once the companion is ready offline. Site saving is independent of observing lists. Clearing browser data removes both.

## Location on Android

The permission line shows what the browser reports. **Allowed** means the site already has access. **Ask** means the browser can ask on a tap. **Blocked** means access is denied. Sky Dot reads this status without requesting coordinates.

If no popup appears after **Use my location**, look for the pin icon on the replacement button. Tap it to try [Chrome’s location recovery control](https://developer.chrome.com/blog/geolocation-html-element) on supported versions. You can also change just this site’s location permission in [Chrome → Site controls → Permissions](https://support.google.com/chrome/answer/114662?co=GENIE.Platform%3DAndroid&hl=en). Keep your site data to preserve your lists.

Tap **Use my location** and allow the request. The companion asks for a fresh position and retries once with high accuracy if the first request times out or returns no position. Check the estimated accuracy before sending. If it exceeds 1 km, tap **Improve accuracy** to request a more precise reading.

- **Location blocked** — In [Chrome site settings](https://support.google.com/chrome/answer/142065?co=GENIE.Platform%3DAndroid&hl=en), allow location for the site. In [Android app permissions](https://support.google.com/android/answer/9431959?hl=en), allow Chrome to access location while in use.
- **Position unavailable** or **Location timed out** — Check that Android Location is on. Keep the tab open and retry with a clear view of the sky.
- To use a map instead, paste latitude and longitude and tap **Set**. Both `40.42, -3.70` and `40,42; -3,70` work. Editing the field cancels any pending result.

## Set up your gear

Tap **Gear** in the bottom bar or [open Setup](https://luismars.github.io/sky-dot-companion/?gear=1) directly. You can do this before choosing a location. Enter your telescope details and tap **Eyepiece ↓** to jump to the shared eyepiece settings. **Save on phone** keeps the changes in this browser. **Discard** restores the last saved setup.

Use **Compare** to check combinations, **Sync** to exchange equipment with Kode Dot and **Files & AI** for backups or a reviewed import. On **Sky**, tap a star on the chart to identify it and use **+** to add it to the plan. Searching by name also works without a site.

## Compare eyepieces

1. Open **Gear → Setup** and replace the example values. Set the focal length without the Barlow. If your old setup already included it, remove that multiplier first. Enter one Barlow factor per telescope, such as 2 for a 2× lens. Leave it blank if you have none. Check **Barlow fitted now** only when using it.
2. Keep **Include in suggestions** checked for the eyepieces you have with you. Save each edit. The four eyepieces are shared by all scopes.
3. In **Plan**, tap **Aim** on an object, then **Eyepieces for…**. Start with **Find the target** for a wide view. **General viewing** aims for a 2 mm exit pupil. **Fine detail** or **Split a close pair** aims for 1 mm in steady air. Look under **Other combinations** to see how magnification, field and exit pupil change.
4. Choose **Review setup**. Check the lens and whether the Barlow should be fitted. Choose **Save on phone** or **Discard**. To use the setup on Kode Dot, send the selected setup or sync all equipment. Physically fit the indicated optics.

These offline suggestions use the active scope, enabled eyepieces and target type. The app considers combinations up to 200× with exit pupils from 0.5 to 7 mm and fields from 0.01° to 30°. The catalog lacks angular sizes and pair separations. It cannot predict how much detail the atmosphere will allow. A tilde indicates a field estimated from the apparent angle.

## Sync equipment with Kode Dot

Use the companion from this build and Sky Dot **00.00.14** or later. In Chrome on Android, open **Gear → Sync**. The query `?sync=1` opens this panel directly. Use a trusted phone paired in KodeOS because pairing also grants console access. On the Kode Dot, open **Menu → Phone** or **Phone** on the first site screen. Leave it on **Ready to receive**.

Sync copies the three telescopes, Barlow factors and fitted states, four shared eyepieces, inclusion settings, names, assignments, active telescope and field ring in the direction you choose. It replaces the destination collection after review. If you have different edits on both devices, download your phone’s JSON backup first and read the Kode Dot before sending anything. There is no automatic conflict resolution.

1. **Kode Dot to phone** — Tap **Read from Kode Dot**. Choose your paired Kode Dot, then **Share** on its screen. Compare the old and new values on the phone and choose **Save changes** or **Cancel**. If the collections match, the phone confirms that immediately. You can now download a backup.
2. **Phone to Kode Dot** — Check every slot, including any remaining examples. Choose **Save on phone** for any edits. Tap **Send all to Kode Dot**, check the preview and tap **Send all**. Choose your paired Kode Dot. On its review screen, press Up or tap the list to switch between names and values. Choose **Apply** or **Decline** within a minute. A name the display font cannot show appears as **See phone**. The original text stays intact.
3. **Check the result** — Reopen **Menu → Phone** and read again. Check for a match, especially after an interrupted transfer. If the final reply was lost, the Kode Dot may already have saved the changes.

Equipment sync leaves the site, time, alignment, lists, logs and NFC links alone. An existing tag still points to its numbered telescope slot even if you replace the telescope there. To update just one scope and shared eyepiece after site setup, use **Send selected setup**. This transfer updates those slots, the Barlow, inclusion setting and ring, leaving the names on each device unchanged.

## Move equipment between phones

[Open Files & AI](https://luismars.github.io/sky-dot-companion/?files=1) or choose **Gear → Files & AI**. The first setup uses example optics. Give each telescope and shared eyepiece a name, check the specifications and choose **Save on phone** before switching slots.

1. Choose **Download JSON** on the old phone. Keep the file before clearing browser data. **Copy JSON** also works for a text transfer.
2. On the new phone, choose the file or paste the JSON and tap **Review changes**. Check the old and new values, including which scopes use each shared eyepiece. Choose **Save changes** or **Cancel**. The whole backup can be restored offline once the companion is cached.

The backup includes three telescope slots, four shared eyepiece slots, their assignments, names, active telescope and field ring setting. Locations, observing lists, notes and NFC tags are excluded. Review names before sharing a file, clipboard text or link with someone else.

### Set up with AI

Open **Set up with AI → Copy AI prompt**, paste it into your preferred chat and give it the specifications and slot numbers you want to change. The prompt uses an example and does not include your own gear. If you want help editing an existing setup, include the JSON you choose to share. Ask for the JSON object alone and paste it into **Import equipment**. Check any suggested measurements against your own equipment.

For telescope-only edits, use `"eyepieces": []` and omit `eyepieceSlot` to keep each telescope’s current eyepiece. A new phone starts with example assignments. Setting `barlowFactor` makes a Barlow available for comparison. Add `"barlowInUse": true` only if it is fitted. Omitting that flag keeps the saved state. Review the assignments and fitted state before saving.

[Review an example change](https://luismars.github.io/sky-dot-companion/?gear=1#equipment=%7B%22version%22%3A1%2C%22activeScope%22%3A2%2C%22fieldRing%22%3Atrue%2C%22telescopes%22%3A%5B%7B%22slot%22%3A2%2C%22name%22%3A%22Travel%2090%22%2C%22apertureMm%22%3A90%2C%22focalLengthMm%22%3A625%2C%22eyepieceSlot%22%3A3%7D%5D%2C%22eyepieces%22%3A%5B%7B%22slot%22%3A3%2C%22name%22%3A%22Wide%22%2C%22focalLengthMm%22%3A12.5%2C%22apparentFieldDeg%22%3A62%2C%22fieldStopMm%22%3A11%7D%5D%7D) · [Equipment JSON Schema](https://luismars.github.io/sky-dot-companion/equipment.schema.json)

```json
{
  "version": 1,
  "activeScope": 2,
  "fieldRing": true,
  "telescopes": [
    {
      "slot": 2,
      "name": "Travel 90",
      "apertureMm": 90,
      "focalLengthMm": 625,
      "eyepieceSlot": 3
    }
  ],
  "eyepieces": [
    {
      "slot": 3,
      "name": "Wide",
      "focalLengthMm": 12.5,
      "apparentFieldDeg": 62,
      "fieldStopMm": 11
    }
  ]
}
```

A partial update uses the same format as a backup. Include both arrays and leave one empty to change just the other group. List each changed slot once with all its optical measurements. Omitted slots, names, `activeScope` and `fieldRing` retain their existing values. An empty name clears the label. Use 0 for an unknown field stop. The companion checks duplicate slots and the field ring against the merged setup. Imports are limited to 16 KB.

## Plan with AI

Set a site and choose **Plan with AI**. Pick a goal, review the prompt and copy it to a chat of your choice. Paste the resulting catalog names back, one per line or separated by commas. Review the matches and choose whether to add them to your plan. Only send a plan after checking it. [Try a three-object review](https://luismars.github.io/sky-dot-companion/#plan=%5B%22M45%22%2C%22M42%22%2C%22Sirius%22%5D).

The app has no AI account, API key, analytics or cloud database. No prompt is submitted automatically. The suggested prompt contains equipment and sky estimates, which can reveal information about your observing conditions. It excludes coordinates and log entries. GitHub serves the public files. Saved sites, lists, equipment and notes use browser storage. Clearing site data removes them. Plan links contain target names. Equipment links contain the proposed setup, including any labels. Both open a review screen. The fragment is cleared from the address bar after opening.

### Optional desktop MCP server

The [local server](mcp/server.mjs) uses standard input and output and the same catalog as the phone. It has no network listener, Bluetooth access or access to phone storage. Use a compatible desktop MCP client and Node.js 22 or later. No installation is needed for the phone workflow above.

```sh
git clone https://github.com/LuisMars/sky-dot-companion.git
cd sky-dot-companion/mcp
npm ci --ignore-scripts
npm test
```

Add the following entry to your client's MCP configuration using the actual absolute file path. The exact settings format depends on the client.

```json
{
  "mcpServers": {
    "sky-dot": {
      "command": "node",
      "args": ["/absolute/path/to/sky-dot-companion/mcp/server.mjs"]
    }
  }
}
```

- `search_sky_catalog` looks up names and aliases.
- `suggest_observing_targets` takes user-supplied coordinates and a UTC start. It estimates altitude every five minutes and ranks bright stars and Messier objects. Only share a location with a client you trust.
- `build_sky_plan` validates up to 32 targets and returns a review link. Open that link on the phone. You can also paste just the names.
- `build_sky_equipment` accepts equipment JSON and returns a validated proposal and phone review link. The server cannot read the phone’s stored slots. The phone checks the merged setup before saving.

Example requests for a connected client

> Find six bright objects for a 90 mm telescope near Madrid at 2026-12-23T21:00:00Z, latitude 40.4 and longitude −3.7. Prioritize objects that set first. Make a Sky Dot review link.

> Use build_sky_equipment for scope 2 with 90 mm aperture, 625 mm focal length and eyepiece 3. That eyepiece is 12.5 mm with a 62 degree apparent field and 11 mm field stop. Leave all other slots alone and send me a review link.

## Local development

Serve the static site from the repository root with `python3 -m http.server 8765 --bind 127.0.0.1 --directory docs`. Open [the preview](http://127.0.0.1:8765/). Update the release in `docs/sw.js` and the matching script and stylesheet queries in `docs/index.html` when changing the site. Keep catalog ordering aligned with the firmware.

The browser and MCP tool share [equipment.js](docs/equipment.js). Regenerate the published schema from the repository root with `node -p "JSON.stringify(require('./docs/equipment.js').schema,null,2)" > docs/equipment.schema.json` after changing the format. The MCP tests check that it stays in sync.

With Playwright and its Chromium browser available, create `build-sim/` and run each script in `test/` with Node. The browser tests simulate Bluetooth. Run `npm test` in `mcp/` for the stdio integration test.

[Source and data credits](docs/NOTICE.md) · [GPL v3](LICENSE)
