# Sky Dot companion

[Open Sky Dot on your phone](https://luismars.github.io/sky-dot-companion/)

Build a telescope observing plan using a catalog of 9,761 entries. The companion works in a browser and can send your site, time, list, target and equipment to Sky Dot 00.00.11 on Kode Dot. It opens in daylight colors. Tap **Night** for a red display. The browser remembers that choice on this device. System dialogs may still be bright.

## Connect your Kode Dot

1. Use Chrome on Android with Bluetooth enabled. Pair your own trusted phone in KodeOS settings. Pairing grants console access. On the Kode Dot, open Sky Dot and choose **Menu → Phone**. Keep **Ready to receive** open.
2. On the phone, tap **Use my location** or enter decimal coordinates. Tap **Send site and time**, choose your Kode Dot and check the values on its screen. Choose **Apply** within a minute. Sending time resets alignment, so do this before aligning.
3. Choose **Plan → Set date and observing hours** on your phone. The clock at the top shows live UTC. Scheduled hours use the phone’s local time zone. Add objects from **Sky** or open suggestions in **Observing lists**. Altitudes are approximate. Check darkness, local obstructions and Moon position separately.
4. Save the list on the phone for later. Use **Send to Kode Dot** to merge the selected data. The Kode Dot appends new objects up to a total of 32. Existing favorites keep their positions. To follow the exact phone order without changing alignment, select **Aim → Send [object] only** after setup. Reopen **Menu → Phone** for each transfer.

Wait for **Ready offline** before leaving network coverage. Reopen this same URL and set your observing site each time. The cached app works without a hotspot. If your browser lacks Web Bluetooth, use manual site entry on the Kode Dot. See [Web Bluetooth availability](https://developer.mozilla.org/en-US/docs/Web/API/Web_Bluetooth_API).

## Plan for another observing site

1. On **Site**, tap **Choose on map**. Zoom in until **Use this site** becomes available. Tap the destination or slide the map under the crosshair. Check the coordinates before confirming. Opening the online map requests tiles from OpenStreetMap for the area in view, starting at your selected site if you have one. The map works without phone location access.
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

## Plan with AI

Set a site and choose **Plan with AI**. Pick a goal, review the prompt and copy it to a chat of your choice. Paste the resulting catalog names back, one per line or separated by commas. Review the matches and choose whether to add them to your plan. Only send a plan after checking it. [Try a three-object review](https://luismars.github.io/sky-dot-companion/#plan=%5B%22M45%22%2C%22M42%22%2C%22Sirius%22%5D).

The app has no AI account, API key, analytics or cloud database. No prompt is submitted automatically. The suggested prompt contains equipment and sky estimates, which can reveal information about your observing conditions. It excludes coordinates and log entries. GitHub serves the public files. Saved sites, lists, equipment and notes use browser storage. Clearing site data removes them. Imported links contain target names only and open a review screen.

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

Example request for a connected client

> Find six bright objects for a 90 mm telescope near Madrid at 2026-12-23T21:00:00Z, latitude 40.4 and longitude −3.7. Prioritize objects that set first. Make a Sky Dot review link.

## Local development

Serve the static site from the repository root with `python3 -m http.server 8765 --bind 127.0.0.1 --directory docs`. Open [the preview](http://127.0.0.1:8765/). Update the release in `docs/sw.js` and the matching script and stylesheet queries in `docs/index.html` when changing the site. Keep catalog ordering aligned with the firmware.

With Playwright and its Chromium browser available, create `build-sim/` and run each script in `test/` with Node. The browser tests simulate Bluetooth. Run `npm test` in `mcp/` for the stdio integration test.

[Source and data credits](docs/NOTICE.md) · [GPL v3](LICENSE)
