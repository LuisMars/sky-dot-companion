# Sky Dot companion

[Open Sky Dot on your phone](https://luismars.github.io/sky-dot-companion/)

Build a telescope observing plan using a catalog of 9,761 entries. The companion works in a browser and can send your site, time, list, target and equipment to Sky Dot on Kode Dot. It opens in daylight colors. Tap **Night** for a red display. The browser remembers that choice on this device. System dialogs may still be bright.

## Start on Home

- **Install on Kode Dot** opens the [installation page](https://luismars.github.io/sky-dot-companion/?install=1) with [microSD installation steps](https://docs.kode.diy/internals/gui/launcher). With the test file available, copy `skyhopper.bin` to the card, open **Apps → All**, select Sky Dot and press **TOP**. KodeOS may move older apps to the card to make room. After the Dot restarts, select **I’ve installed Sky Dot** in the companion.
- **Connect** is always available above the desktop sidebar or in the phone header. Choose Equipment, Plan or Logbook there. Once you confirm installation, Home puts connection first on compatible browsers. Selecting a device and sending data are separate actions.
- **Plan a session** opens the site picker. This browser reuses your last saved site. Choose **Start a new plan** and **Set hours** to see when each object will be visible.

## Observe with a plan on .23

1. **Plan on a PC or phone.** Choose **Plan with AI**, copy the prompt to your preferred chat and paste the reply. Review the catalog matches and choose **Use this plan**. You can also add targets yourself or open a saved list.
2. **Send before observing.** Check the location and UTC on the Dot separately. In the .28 simulator choose **Start observing → Receive plan** for your first plan. For a replacement or on .24, open **Menu → Sync**. Choose **Send plan** in the browser, use Bluetooth or Wi-Fi and approve **Apply** on the Dot. Only the target list and optional aim travel with the plan. Hours and altitude preferences stay in your browser.
3. **Observe offline.** The Dot offers the next unlogged target above the horizon in plan order. Pick a nearby star if prompted, center it, tap **Align here** and hold still. In the .28 simulator, follow the arrow, choose **Seen** after a sighting or **Skip** to come back later. On .23 and .24, use **Log & next** for sightings. To resume a saved plan, open **Menu → Plan → Start plan**.
4. **Bring the log back.** Choose **Share log** before closing Sky Dot. In the browser, select **Import observations** or **Connect → Logbook**, read the log, approve **Share** on the Dot and confirm the sightings you want to keep. A reminder on Home survives reloading the same browser after sending a plan. The observation records only reach the browser when you import them.


After reloading, use **Reopen** on Home or Plan to restore the most recently saved list with its hours.

## Move targets from a computer to a phone

Choose **Plan → List options → Share targets**. Scan the QR code or copy the link, then check the target names before adding them to the phone’s plan. Only the ordered catalog names are in the link. Choose your site and times on the phone. The receiving browser needs the public companion or a copy already cached there.

**Connect → Show QR code** starts with the public URL shown on the Dot. Choose **Include my targets** if you also want to share your current list. Neither link grants Bluetooth access, sends data to the Dot or carries your location.

## Connect your Kode Dot

Open **Menu → Sync** on Sky Dot. In the companion, select **Connect** and choose what to move. On .22 and earlier, choose **Phone** instead of Sync and **Field** instead of Logbook on the Dot.

| Action | Direction | Review |
| --- | --- | --- |
| Equipment | Either way | Review all three telescopes and four eyepieces before replacing a set. Barrel sizes and Barlow names stay in the browser. |
| Plan | Browser to Dot | Apply up to 32 targets in order. Open **Menu → Plan** to follow them. |
| Logbook | Dot to browser | Share the checklist, then select which observations to import. |

### Wi-Fi on .22 and later

On .23, the Dot shows the QR code and `luismars.github.io/sky-dot-companion/` on both Sync and Wi-Fi sync. On a PC or phone, scan the code to open **Connect**, or type the address and select **Connect**. If you have an open draft, stay in that tab. Choose Equipment, Plan or Logbook. Only enter the one-time code in the companion for the task you selected.

The **Manual IP** on the Dot is a fallback for discovery. If you open that IP in a browser, **Open Sky Dot** takes you to the companion. On .22 the old local page mentions only Logbook. Use Connect in the companion for all three tasks.

Join the same trusted Wi-Fi in KodeOS and on the computer or phone. Choose **Wi-Fi sync** on the Dot. The companion looks for `sky-dot.local` and may request [local network access](https://developer.chrome.com/blog/local-network-access). Choose Wi-Fi for the task and enter the eight digits shown on your Dot. If discovery fails, enter the private IPv4 address shown there. On the Dot, choose **Share** to read, **Apply** to accept a change or **Decline** to cancel. Reopen Wi-Fi sync for each task.

Wi-Fi uses unencrypted HTTP. The code works once, expires after two minutes and closes after five failed attempts. **Stop**, Back, screen suspension or an address change ends sharing. Discovery retrieves a public service name and capabilities. The approved web origins are `https://luismars.github.io` and the loopback preview on port 8791 at `127.0.0.1` or `localhost`. Some browsers or networks block local connections. On .19 through .21 Wi-Fi supports log import only.

### Bluetooth

Use Bluetooth for site and time or a single target. Single equipment setups can also use Wi-Fi from .26. Earlier versions use Bluetooth for this action.

Bluetooth works without shared Wi-Fi. Select **Connect → Connect Bluetooth** to keep a link open between transfers. This checks access to the Sky Dot service without sending anything. Tap **Connected** to disconnect. You can also start a single transfer without opening a session. That link closes when the transfer finishes.

Losing range, closing the page or putting either device to sleep can interrupt the connection. **Reconnect** uses the selected device again without replaying any requests. Browsers with [getDevices support](https://developer.mozilla.org/en-US/docs/Web/API/Bluetooth/getDevices) can recover the authorised device selection after a reload in the same tab. The selection uses session storage. Disconnecting or clearing it removes the selection from the companion. Manage pairing separately in KodeOS.

1. Use Chrome on Android with Bluetooth enabled. Pair your own trusted phone in KodeOS settings. Pairing grants console access. On the Kode Dot, choose **Sync** on the first site screen or **Menu → Sync**. Keep **Ready to receive** open.
2. On the phone, open **Site** and tap **Use my location** or enter decimal coordinates. Open **Connect → Site & time** and tap **Send site and time**, choose your Kode Dot if prompted and check the values on its screen. The phone refreshes UTC after the Bluetooth chooser closes. Choose **Apply** within a minute. Sky Dot 00.00.15 and later cancel pending phone requests on disconnect. If the connection drops after approval, check the Dot before retrying. Sending time resets alignment, so do this before aligning.
3. In **Explore** or **Plan**, tap **Set hours** to choose a date, start time, duration and minimum altitude. Both pages use the browser’s local time zone, even when the site is elsewhere. The Dot always receives the current UTC when you send the time.
4. Save the list on the phone for later. Choose **Send plan** to review your targets. Sending a plan keeps the current alignment. Site and time are sent separately from **Connect → Site & time**. Choose **Send over Bluetooth** when ready. From .21, choose **Menu → Plan** to follow up to 32 targets in web order. Apply replaces the previous plan. Sky Dot also appends any new favorites if they all fit. Otherwise it leaves Saved unchanged. Earlier firmware only merges into Saved. Opening a target and choosing **Send [object] only** leaves the plan intact. Reopen **Menu → Sync** for each transfer.

Check the sidebar or phone **Menu** for **Ready offline** before leaving network coverage. Reopen this same URL and check the active observing site. The cached app works without a hotspot. If your browser lacks Web Bluetooth, select a site and open **Connect**. Copy the signed latitude, longitude and UTC into **Observing site** on the Kode Dot. See [Web Bluetooth availability](https://developer.mozilla.org/en-US/docs/Web/API/Web_Bluetooth_API).

## Explore the sky and plan a session

**Explore** shows the chart and catalog for one moment. Use **−1 h** or **+1 h** to look around that time. **Now** shows the live sky. **Return to plan time** restores the scheduled start. Tap **Add** beside objects you want to observe.

In **Explore → Filters**, choose a category such as clusters, galaxies or nebulae. Set minimum altitude and direction for the part of the sky you can see. Choose a magnitude limit for brighter objects. The count updates as you make choices. With a site set, try **Clusters → 20° → East → ≤ 6 mag**. Step forward an hour to see how the results change.

On phones, tap **Chart** to see up to eight of the highest ranked matches above the horizon. Squares mark matches and circles mark planned objects. **Reset** above the results restores the default filters while keeping your search. **Solar system** lists objects by name. Check their positions on the Dot. Brightness and altitude alone cannot guarantee a good view.

A preview in Explore leaves a scheduled plan unchanged.

The daylight, twilight and night estimates use the [US Naval Observatory solar coordinates](https://aa.usno.navy.mil/faq/sun_approx) and [twilight definitions](https://aa.usno.navy.mil/faq/RST_defs). **Start at nightfall** moves the start to the next five-minute sample at or below −18° solar altitude, if there is one within 24 hours. Moonlight, weather and obstructions can still limit visibility.

### Choose a night

Open **Set hours**. With no hours saved, it starts at tonight's nightfall for three hours, or now if it is already dark. Tonight starts when the Sun reaches 18° below the horizon. In summer, where it never gets that low, tonight starts at 12° below, and where it never gets there either, now. Past the middle of the night's darkness, with under an hour of it left, tonight means the next nightfall. Under the hours are 14 nights, and **Show more** adds 14.

Each night has a bar from 18:00 to 07:00 at the site. It marks full darkness and shows which part of it has the Moon up and more than a quarter lit. With targets in your plan, "3 of 5" means three of five have no note under [Ratings](#ratings) in your hours. Planets and the Moon count too. A row can also say **New Moon** or **No full darkness**. Picking a night changes the date and keeps your start time, duration and altitude. Nothing changes in the plan until you tap **Set hours**.

### Read the plan

**Plan** opens with the night at your site, from sunset to sunrise. The chart shows how high each target stands, with lighter shades for twilight and a dotted line for the Moon. Your hours stand out from the rest of the night, and the thicker part of a curve is the time a target is usable. The dashed line is your minimum altitude. Without hours it shows tonight.

Drag along the chart, tap it or use the arrow keys to move the time. Each target's row shows its altitude and direction at that moment. The line under the chart gives the hours of full darkness, how lit the Moon is and when it rises or sets. Times use five-minute samples.

With hours set, each row also has a bar for the session, which separates usable dark time from usable time under moonlight, plus the highest altitude and when it gets there. "5 of 6 targets suit these hours" counts the same targets as the night's row in **Set hours**. A session which starts after midnight is named after its evening, such as **Night of Tue 5 Jan**.

Tap a target to choose it and open its details:

- **Transit** with altitude and side of the sky, and rise and set times for that night
- airmass and hour angle at the time on the chart
- distance from the Moon, J2000 coordinates and constellation. Planet coordinates are for the time on the chart
- size and average surface brightness in magnitudes per square arcsecond, from catalog values
- the saved eyepiece to start with, its magnification, true field and exit pupil
- for Jupiter, transits of its large moons and their shadows that night, within about six minutes

Planets and the Moon show their magnitude, apparent size and percent lit in their row.

**Add targets** and **Send plan** stay on screen. **List options** holds **Save list**, **Open a saved list**, **Sort by best time**, **Sort by setting time**, **Reorder or remove** and **Share targets**. **Sort by best time** puts each target near its highest point in your hours, so targets which are already sinking come first. To remove a target, choose **Reorder or remove**, tap the cross beside it and then **Done**. **Undo sort** brings the old order back. Save the list to keep your targets and hours after a reload.

### Events

**Coming up** in Plan lists the next events you can see from your site, and **Show 12 months** lists a year:

- solar and lunar eclipses
- oppositions of Mars to Neptune
- greatest elongations of Mercury and Venus
- planets within 1.5° of each other, and the Moon within 2° of a planet
- the maximum of nine major meteor showers

The time is the best moment to look. Tap an event to open **Set hours** around it. Nothing changes until you tap **Set hours**. An event on the planned night also shows above the chart. Events after midnight are listed under the evening before, as **Night of**, and solar eclipses under their calendar day. Meteor shower dates and rates are from the International Meteor Organization's 2027 calendar. The rate, ZHR, is for a perfect sky with the radiant overhead, so expect fewer. Faint penumbral lunar eclipses are left out. Never look at the Sun without a certified solar filter.

### Ratings

A target gets a note when something is in the way: below your minimum altitude, not dark enough, too faint for this sky, close to the Moon, or faint detail hidden by moonlight. A galaxy or nebula gets the last note when the Moon leaves it less than an hour, or takes some of a shorter window. The Moon, Mercury and Venus count from sunset, Mars, Jupiter and Saturn from 6° below the horizon, and Uranus and Neptune from 12°; moonlight does not count against them. No note means none of these applies. The notes are estimates from your site's sky brightness, your telescope's aperture (150 mm if none is saved), catalog brightness and size, and the Sun and Moon calculated in the browser. Galaxies and nebulae need the Sun 18° below the horizon; stars, double stars and clusters count from 12°. The calculation knows nothing about weather, trees, nearby lamps or your eyes.

### Seasons

With hours set, a target can show a line such as "Best from now to 20 February", "Last good evenings, until 20 January" or "Not yet, from 15 April in your hours". It looks at your start time, duration and minimum altitude over a year and ignores the Moon. For hours on a later date, the year starts at that evening and the first line reads "Best until 20 February". Otherwise it starts today. A target without a note under [Ratings](#ratings) shows no "Not yet" line, since it is up in your hours. Tap a line with a date to open **Set hours** on that evening.

## Suggestions for your site

Choose a site and the **Site** screen lists targets under it. They are for tonight, three hours from the start described under [Choose a night](#choose-a-night), or for your observing hours if you set them. The first eight mix different kinds of object, and **Show more** adds eight. They come from Messier objects, brighter NGC and IC objects, double stars and bright stars. Objects in their last good weeks of the season rank higher.

Each row gives the highest altitude and, when your saved gear allows, which eyepiece fits the object. **Add** puts it in the plan. **Add all to plan** stops at 32 targets. Without saved gear the list assumes a 150 mm telescope and leaves out eyepiece advice.

### Hide objects you have seen

**Hide objects I've seen** is on at first and shows how many it hides. An object counts as seen if your logbook has it under any of its names, or if you tap **Seen** on its row. **Seen** is only a mark: it adds nothing to the logbook, and **Undo** removes it. Turn the checkbox off to see marked objects again and tap **Seen** once more to unmark one. Objects in your logbook stay seen. This setting changes suggestions and **Plan with AI**, never your plan, the nights or search.

## Sky brightness

Each site has a sky brightness in magnitudes per square arcsecond at the zenith. A larger number is a darker sky. When you choose a site that has no value yet, by any method, Sky Dot looks up an estimate and labels it **estimated**. Tap **Change** to pick City, Suburb, Rural or Dark, or to type a reading from a sky quality meter. A reading keeps two decimals and shows one. Your value is never replaced by an estimate. Plan and Site show the Bortle class which usually goes with that brightness, as "about Bortle 4". It is a rough match, since the scale describes what you see. Enter your own class to replace it. Neither changes ratings. If there is no estimate, for example offline at a new place or outside 60° S to 75° N, ratings assume a suburban 20.0 until you set a value.

The estimate comes from the World Atlas 2016, which models artificial light from 2015 satellite data. It can be wrong for your exact spot. See [NOTICE](docs/NOTICE.md) for the credit and license.

**Pick on map** has a **Light pollution** checkbox. Darker shades mean darker skies. Zoom in if the map asks you to. The layer needs a recent browser.

## What the companion requests

| From | What | When |
| --- | --- | --- |
| The host of the companion | The app files and the offline city list | On first visit and after an update |
| The host of the companion | Sky brightness data for a 5° by 5° area, and its credit | For a site that has no value yet, and for the area in view with **Light pollution** on |
| `tile.openstreetmap.org` | Map images for the area in view | While the map is open |
| `sky-dot.local` or the address you enter | Wi-Fi sync with your Dot | When you choose Wi-Fi |

Exact coordinates are not sent for brightness, only which 5° file is wanted. The browser keeps up to 60 of those files for offline use. City search, suggestions, ratings, planets, events and the Moon are worked out in the browser. **Use my location** asks your browser, which may use its own location service.

## Record an observation

In **Plan**, tap the target, then open **Logbook** from the desktop sidebar or phone menu. You can also type a name. An untouched form follows the current target. Once you start writing, your draft stays with its original object while you navigate. Check the displayed setup, then tap **Log observation**. The timestamp is the current UTC, even when previewing another date.

Choose **Export log** for a JSON copy of the observations alone. This file omits saved sites. Use **Backups** for a restorable copy of all your saved data. Older entries may show example gear if you logged before saving equipment.

### Bring observations back from Kode Dot

This needs the new companion and Sky Dot 00.00.19 or later. On .28, choose **Seen** on the aligned chart or **Skip** to move on. Once the remaining visible targets have all been skipped, choose **Try again** or **Finish night**. Skipped targets never enter the log. Use **Undo** immediately or open an older entry in Logbook and choose **Undo** with its name. On .23 and .24 use **Log & next** for guided sightings. From preview in .28, **Logbook → Log manually** asks you to confirm that you saw the object. The Dot holds up to 64 objects until restart. Import before leaving the app.

- **Bluetooth**. Open **Menu → Sync** on the Dot. In **Logbook → Import from Dot**, select **Read over Bluetooth** and approve **Share** on the Dot.
- **Wi-Fi**. Choose **Menu → Sync → Wi-Fi sync** on .23, **Phone → Wi-Fi sync** on .22 or **Wi-Fi log** on .19 through .21. Choose **Connect → Logbook** in the companion, read over Wi-Fi and approve **Share**. With .26 or later and the matching companion, each entry includes the telescope aperture, focal length, eyepiece focal length and fitted Barlow factor captured at the time. Older clients receive the catalog ID and UTC only. Older backups display **Setup unrecorded**.

Review the list, uncheck any objects to skip and choose **Import**. Private notes, equipment names and site coordinates stay out of this transfer. A missing time remains unknown. Entries with the same object and timestamp are skipped. The Dot checklist stays intact.

### Back up and restore

Open **Logbook → Backups**. Include site names and coordinates only if you want to keep those in the file. The backup contains private notes, saved gear, named plans and your **Seen** marks. Saved sites carry their sky brightness and Bortle note. It excludes unsaved work, pairing information and device codes.

- **Choose folder** appears in browsers with [folder access](https://developer.mozilla.org/en-US/docs/Web/API/Window/showDirectoryPicker). Choose a private folder already synced by [Google Drive for desktop](https://support.google.com/drive/answer/10838124) or another drive app. The browser writes dated JSON files after changes while the page is open. The drive app handles cloud copies. Check its sync status separately. Files are plain text. Review access and remove obsolete copies yourself.
- **Reconnect** renews browser permission. **Back up now** writes a fresh copy. **Stop backups** forgets the folder and leaves existing files alone. Stop and reconnect to change whether sites are included.
- **Download** saves one backup without a folder connection. On a new browser, choose **Restore from file** and pick that file or a dated folder copy. Check the counts before choosing **Add to this browser**. Existing observations and named plans or sites take precedence. Saved gear imports into an empty collection only. This is a one-way backup with manual recovery. Changes on another device never silently replace your work.

## Plan for another observing site

1. On **Site**, tap **Pick on map**. Zoom in and wait for the map tile under the crosshair to load before choosing **Use this site**. If it fails, close the map and paste coordinates or use a saved site. Tap the destination or slide the map under the crosshair. Check the coordinates before confirming. Opening the online map requests tiles from OpenStreetMap for the area in view, starting at your selected site if you have one. The map works without phone location access. Turn on **Light pollution** to shade the map: darker areas have darker skies.
2. You can also paste decimal coordinates or a full Google Maps, Apple Maps or OpenStreetMap link and tap **Use once**. The browser reads the coordinates locally. Check whether the result says **Map pin** or **Map center**. A short link such as `maps.app.goo.gl` hides the coordinates. Open it in Maps and [hold a spot to copy its coordinates](https://support.google.com/maps/answer/18539?hl=en&co=GENIE.Platform%3DAndroid).
3. Enter a **Site name** and tap **Save and use**. You can paste coordinates and save them in one step. Repeat with a different name for each place. The browser stores coordinates rounded to the Kode Dot’s 0.01° resolution. Tap a name under **Saved sites** to switch places, including offline. Sky Dot reopens the last saved site you used, or the most recently saved one if no selection remains. Temporary coordinates are never saved automatically. Use **Delete** to remove a saved site.
4. Open **Plan** and set the observing hours in the phone’s time zone. The chart and suggestions use the selected site. To set the Kode Dot when you arrive, use **Connect → Site & time** before alignment.

Map tiles require internet. Saved sites, full links containing coordinates and manual entry work offline once the companion is ready offline. Site saving is independent of observing lists. Clearing browser data removes both.

## Location on Android

The permission line shows what the browser reports. **Allowed** means the site already has access. **Ask** means the browser can ask on a tap. **Blocked** means access is denied. Sky Dot reads this status without requesting coordinates.

If no popup appears after **Use my location**, look for the pin icon on the replacement button. Tap it to try [Chrome’s location recovery control](https://developer.chrome.com/blog/geolocation-html-element) on supported versions. You can also change just this site’s location permission in [Chrome → Site controls → Permissions](https://support.google.com/chrome/answer/114662?co=GENIE.Platform%3DAndroid&hl=en). Keep your site data to preserve your lists.

Tap **Use my location** and allow the request. The companion asks for a fresh position and retries once with high accuracy if the first request times out or returns no position. Check the estimated accuracy before sending. If it exceeds 1 km, tap **Improve accuracy** to request a more precise reading.

- **Location blocked** — In [Chrome site settings](https://support.google.com/chrome/answer/142065?co=GENIE.Platform%3DAndroid&hl=en), allow location for the site. In [Android app permissions](https://support.google.com/android/answer/9431959?hl=en), allow Chrome to access location while in use.
- **Position unavailable** or **Location timed out** — Check that Android Location is on. Keep the tab open and retry with a clear view of the sky.
- To use a map instead, paste latitude and longitude and tap **Use once**. Both `40.42, -3.70` and `40,42; -3,70` work. Editing the field cancels any pending result.

## Fit a Kode Dot to a telescope

Open **Mount designer** or use [the mount designer](./docs/index.html?mount=1). Choose **Printed cradle** for a fitted tray or **Sleeve + straps** for a removable attachment without a printer. Mount inputs last for this page session. They are separate from observing gear and never sent to the Dot.

Follow **Tube → Case → Straps → Grip → Review**. Each step changes the fields and 3D view. On a phone, choose **Preview** to see the model and **Back to sizing** to resume. The guides change with each step. **Review** collects the guides, size checks and STL export.

The [rear connector](https://docs.kode.diy/device/expansion) carries power and USB data. Kode describes a [magnetic dock](https://kode.diy/product/kode-dot) but does not rate it here for supporting a moving telescope load. The cradle uses mechanical retention. Keep the four contacts clear and avoid placing conductive parts across them.

### Choose the tray back

Open [Case](./docs/index.html?case=1) and choose a back for any printed cradle. **Plain** is the default. Switching between **Flex grip**, **Elastic** and [Open tray](./docs/index.html?mount=1&grip=open) keeps the back and its measurements. Open tray also shows the three choices on the Grip step. The preview and STL use the same geometry. Switching to Sleeve + straps clears the selection.

| Option | Printed geometry | Starting dimensions |
| --- | --- | --- |
| Plain | Solid bed above both strap tunnels | No inserts |
| Magnets only | Two round recesses with closed bottoms | 4 mm diameter, 3.6 mm deep, 14.2 mm center spacing |
| Pogo + cable | Rectangular recess and a left, right, front or back cable exit | 19.7 × 7 × 8.3 mm pocket, 5 mm exit |

These are **estimates for a prototype**. The [Adafruit 5412 drawing](https://cdn-shop.adafruit.com/product-files/5412/5412_C17238_4P.pdf) supplied the example connector envelope and magnet spacing. The allowances, depth and location still need checking against your hardware. The center starts halfway across the case, 41% of its length from USB-C. Select **Adjust dimensions** and enter C and D from the [rear measurement sheet](docs/rear-dock.svg). With the screen up, **Front** leads toward the expansion header and **Back** toward USB-C. Check the bend clearance at the chosen exit with any accessories fitted. The bed rises by the pocket depth to keep both strap tunnels intact.

Use the corner grips or elastic as the main restraint. For Open tray, add an independent tether before tilting the telescope. Magnetic holding force is untested. Secure and insulate inserts below the surface and verify polarity before fitting. Test for movement, slipping and rotation on the bench. A direct magnetic mount is only a concept.

The plug recess provides space only. Use a confirmed mating connector and check the fit without power. Verify contact spacing, pin order, cable strain relief and depth with the case seated. A [Kode Charging Base](https://kode.diy/product/charging-base) is a desktop stand. A power bank can be strapped separately to the tube and connected through USB-C. Kode warns against [connecting USB-C and the rear dock at the same time](https://docs.kode.diy/device/expansion).

Select any measurement drawing to enlarge it and see where to measure. The labels follow the values you enter. Small details are enlarged for clarity. The drawings work offline and without WebGL.

Enter the outer tube diameter or circumference where the tray will sit. Measure the Dot with its case, the tape width and thickness, and the compressed liner. The 150 mm tube and 43 × 73 mm case are examples. With 16 × 2 mm tape the example tray has two 18 × 3 mm channels. The estimated cut is 64 cm per strap, including 10 cm of overlap and 6 cm for routing. Check the path with string and the tape instructions before cutting. A continuous roll of non-adhesive, double-sided hook-and-loop tape fits through the slots without a buckle.

### Fit the flexible cradle

**Flex grip** uses one printed part. Four flexible corners wrap around the case and curl over its rim. The entire tray stops 0.8 mm short of both ends. Two straps pass through the saddle below the case. The shape takes inspiration from [Kode’s silicone case](https://kode.diy/product/silicon-case-kit).

Choose **Play fit** to see removal and refitting. Pause or drag the slider to inspect any step. **Dot only** isolates the device for a closer look at the front rim, curved back and parting line. Drag below the horizontal to see the back. **Tray only** shows the printable geometry. The device, pads and flex are illustrative. A physical print and fit test are still needed.

1. Measure the case width, length, corner radius and height to the rim. Use the smallest clear rim at the four corners, allowing room for the LED, glass, lanyard and controls. The lips overlap the straight rim by 2 mm. The estimate allows for the side gap plus 0.5 mm of variation.
2. Measure along each side from each end to the first feature that must stay open. Use the shortest distance for **Clear side length**. The design reserves the corner radius plus 4 mm for the grip and checks for 0.5 mm of extra space. The example 4.8 mm radius leaves 55.4 mm open along each side of the 73 mm case.
3. Use a flexible material for the prototype. Check the strap tunnels and lip overhangs in your slicer. Test how far the corners flex and whether they return to shape after repeated use. Check that the bed stays steady under strap tension.
4. The 16 mm case thickness is an example. Optional padding under the case defaults to 0 mm. If you add any, measure its compressed thickness and keep it clear of the contacts. Take up slack with shims inside the grips. Support the Dot while easing the corners outward to install or remove it. Remove attached modules first.

### Match the corner curves

The outline and vertical profile are separate adjustments. **Corner radius** describes the rounded outline seen from above. **Corner drop** describes the slope of the front rim compared with its flat area. Bridge the flat rim with a straightedge, avoiding the screen and controls. Measure the vertical gap at the midpoint of each rounded corner. Use the smallest reading. Enter zero for a flat rim.

The example 4.8 mm radius and 1.2 mm drop approximate the shape in [Kode’s product views](https://kode.diy/product/kode-dot). These values are illustrative. Use the outside profile of the case you will mount. The preview mirrors the taper on the back. The lip underside uses the front profile with extra clearance for side play. The lower bed, strap channels and open end planes stay unchanged when you adjust drop. Check for contact with the rim and for rocking on the pads before using the mount.

### Check the openings

Use the four edge views and compare with the [Kode device map](https://docs.kode.diy/device/overview) and [expansion layout](https://docs.kode.diy/device/expansion). Port positions in the preview are approximate.

| Area | What to check |
| --- | --- |
| Top | Keep both rows of the 20-pin expansion header and the module body clear. |
| Left | Leave room for the speaker and for pressing and removing the microSD card. |
| Right | Leave the infrared window unobstructed. |
| Bottom | Check the USB-C plug housing and the microphone opening. |
| Front | The four grips should touch only the outer rim. |
| Back | The solid tray covers the dock. A measured Pogo + cable recess can accommodate a low-profile head. Use the [measurement sheet](docs/rear-dock.svg) to record its position with the case fitted. Check any [module](https://docs.kode.diy/modules/overview) that folds behind the Dot separately. |

**Elastic** and **Open tray** retain their own geometry. Check all openings separately if using either alternative.

### Check for movement

Use a separate short tether and test with a dummy load over padding first. Mark the tray position relative to the tube. Tilt through the intended range and check both the marks and the case position. With the telescope stationary, compare alignment on the same distant fixed target before and after pressing each button. If the base shifts, check the tube diameter, liner and straps. If the case moves inside the tray, refit the pads. Recheck alignment after any adjustment.

The viewer uses [Three.js](docs/NOTICE.md#3d-mount-preview) locally. The two-dimensional diagrams and STL export also work without WebGL. See [StarHop Navigator](https://www.starhopnavigator.com/en/mounting/) for a separate phone clamp and [Zenigo](https://zenigo.app/diy-accessories/) for V-block and finder-shoe examples.

For a local preview run `python3 -m http.server 8791 --bind 127.0.0.1 --directory docs` from the repository root. Open `http://127.0.0.1:8791/?mount=1`. With Playwright installed, run `COMPANION_URL=http://127.0.0.1:8791/ node test/mount.cjs` and `node test/cradle.cjs`.

## Set up your gear

Tap **Gear** in the bottom bar or [open Setup](https://luismars.github.io/sky-dot-companion/?gear=1) directly. You can do this before choosing a location. Choose **Add telescope**, **Add eyepiece** or **Add Barlow** to start with a blank form. Save each item independently. **Try example gear** lets you explore sample values. Choose a telescope and eyepiece, then **Save setup** to remember the pairing.

Select an item, then use its **Edit** or **Remove** button. Removing a telescope leaves your eyepieces and Barlows available. Deletion requires confirmation and only changes this browser. The remaining items keep their original slot numbers. If you remove a shared eyepiece, affected telescopes switch to the first remaining eyepiece, or wait for you to add one. New items reuse the first available slot.

Use **Compare eyepieces** to check combinations. In the sidebar or phone menu, choose **Sync gear** to transfer equipment. Choose **Import & export gear files** there for backups. On **Explore**, tap a star on the chart to identify it and use **Add** to add it to the plan. Searching by name also works without a site.

## Compare eyepieces

1. In **Gear → Setup**, use the telescope’s native focal length. Under **Barlows**, add each accessory once with its own name and factor. Select it and check **Barlow fitted now** only when using it. You can compare every shared Barlow with each compatible eyepiece, regardless of which telescope was active when you added it.
2. Keep **Include in suggestions** checked for the eyepieces you have with you. Save each edit. The four eyepieces are shared by all scopes. Record the holder size on the telescope, the barrel size on each eyepiece and the sizes at both ends of the Barlow. Use the actual opening with your adapter fitted. Leave unconfirmed sizes as **Unknown**.
3. In **Plan**, tap an object, then **Eyepieces for…**. Start with **Find the target** for a wide view. **General viewing** aims for a 2 mm exit pupil. **Fine detail** or **Split a close pair** aims for 1 mm in steady air. Filter by **All**, **No Barlow** or **With Barlow**. A 24 mm eyepiece with a 2× Barlow appears separately as a 12 mm equivalent. Both choices use the same physical eyepiece slot. Look under **Other combinations** for alternatives.
4. Choose **Review setup**. Check the lens and whether the Barlow should be fitted. Choose **Save setup** or **Discard**. To use the setup on Kode Dot, send the selected setup or sync all equipment. Physically fit the indicated optics.

These offline suggestions use the active scope, enabled eyepieces and target type. The browser checks the telescope-to-eyepiece fit directly for a bare eyepiece and checks both interfaces separately with a Barlow. It skips mismatched sizes and flags unconfirmed sizes. Check focus travel, clearance and adapter fit on your equipment. The app considers combinations up to 200× with exit pupils from 0.5 to 7 mm and fields from 0.01° to 30°. The catalog lacks angular sizes and pair separations. It cannot predict how much detail the atmosphere will allow. A tilde indicates a field estimated from the apparent angle.

## Sync equipment with Kode Dot

Open **Connect → Equipment** or **Sync gear**. The query `?sync=1` opens this panel directly. On .22 or later, choose Wi-Fi and enter the code from **Menu → Sync → Wi-Fi sync** when prompted. Bluetooth is available from .14 on a compatible browser such as Chrome on Android. Pair only a trusted phone in KodeOS because pairing grants console access. Leave **Menu → Sync** on **Ready to receive** for Bluetooth.

The current Dot format requires all three telescope slots and four eyepiece slots for a full write. With empty slots, use **Gear → Send over Bluetooth** or **Send setup over Wi-Fi** on .26 or later for a single pairing. A full read from the Dot can refill empty slots after you review and approve the changes.

Sync copies the three telescopes, Barlow factors and fitted states, four shared eyepieces, inclusion settings, names, assignments, active telescope and field ring in the direction you choose. The full Barlow collection, barrel sizes and accessory names stay in browser storage and JSON backups. The current Dot protocol carries the Barlow multiplier and fitted state. Review the saved sizes if you change the hardware in a slot. Sync replaces the destination collection after review. If you have different edits on both devices, download your phone’s JSON backup first and read the Kode Dot before sending anything. There is no automatic conflict resolution.

1. **Kode Dot to browser** — Tap **Read from Kode Dot**. Confirm **Share** on the Dot. Compare the old and new values in the browser and choose **Save changes** or **Cancel**. If the collections match, the phone confirms that immediately. You can now download a backup.
2. **Browser to Kode Dot** — Check every slot, including any remaining examples. Choose **Save setup** for any edits. Tap **Send all gear to Kode Dot**, check the preview and tap **Send all**. On the Dot’s review screen, press Up or tap the list to switch between names and values. Choose **Apply** or **Decline** within a minute. A name the display font cannot show appears as **See phone**. The original text stays intact.
3. **Check the result** — Reopen **Menu → Sync** and read again. Check for a match, especially after an interrupted transfer. If the final reply was lost, the Kode Dot may already have saved the changes.

Equipment sync leaves the site, time, alignment, lists, logs and NFC links alone. An existing tag still points to its numbered telescope slot even if you replace the telescope there. To update just one scope and shared eyepiece after site setup, use the send button in **Gear**. This transfer updates those slots, the Barlow, inclusion setting and ring, leaving the names on each device unchanged.

## Move equipment between phones

[Open Import & export](https://luismars.github.io/sky-dot-companion/?files=1) or choose **Sync gear → Import & export gear files**. Give each telescope and shared eyepiece a name and check the specifications before saving.

1. Choose **Download JSON** on the old phone. Keep the file before clearing browser data. **Copy JSON** also works for a text transfer.
2. On the new phone, choose the file or paste the JSON and tap **Review changes**. Check the old and new values, including which scopes use each shared eyepiece. Choose **Save changes** or **Cancel**. The whole backup can be restored offline once the companion is cached.

The backup includes three telescope slots, four shared eyepiece slots, your shared Barlows, their assignments, names, active telescope and field ring setting. Locations, observing lists, notes and NFC tags are excluded. Review names before sharing a file, clipboard text or link with someone else.

### Set up with AI

Open **Gear → Set up with AI → Copy AI prompt**, paste it into your preferred chat and give it the specifications and slot numbers you want to change. The prompt asks for missing measurements, suggests short names for each item and checks barrel compatibility before returning JSON. The prompt starts with an example. To edit an existing setup, select **Include saved gear and names in the prompt** before copying. Paste the reply in the same window and select **Review changes**. Check any suggested measurements against your own equipment.

Use `holderMm` on a telescope, `barrelMm` on an eyepiece, and both on a Barlow. Values are 24.5, 31.75 or 50.8 for nominal 0.965″, 1.25″ or 2″ sizes. Use 0 for an unknown size. Omit a field to preserve the saved value.

Keep the `telescopes` and `eyepieces` arrays even if empty. Add accessories separately, for example `"barlows": [{"slot": 1, "name": "Short", "factor": 2}]`. To assign one to a telescope use `barlowSlot` and set `barlowInUse` only when fitted. Earlier backups with a per-telescope factor are accepted.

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

A partial update uses the same format as a backup. Include both arrays and leave one empty to change just the other group. List each changed slot once with all its optical measurements. Omitted slots, names, `activeScope` and `fieldRing` retain their existing values. An empty name clears the label. Backups preserve empty slots with optional `clearTelescopes` and `clearEyepieces` arrays of slot numbers. A slot cannot be cleared and filled in the same update. Use 0 for an unknown field stop. The companion checks duplicate slots and the field ring against the merged setup. Imports are limited to 16 KB.

## Plan with AI

Choose **Plan with AI** on an empty plan, or **List options → Open a saved list → Plan with AI** to add to a draft. Without a site you get general catalog suggestions. With a site, candidates are ranked like the suggestions, for your observing hours or for tonight, and seen objects are left out while **Hide objects I've seen** is on. The prompt includes each qualifying time window, accounts for your saved eyepiece combinations and asks for up to eight additions within the 32-target limit. A full plan requests a replacement for review. Pick a goal, review the prompt and copy it to a chat of your choice. Paste the resulting catalog names back, one per line or separated by commas. Review the matches and choose whether to add them to your plan. Only send a plan after checking it. [Try a three-object review](https://luismars.github.io/sky-dot-companion/#plan=%5B%22M45%22%2C%22M42%22%2C%22Sirius%22%5D).

The app has no AI account, API key, analytics or cloud database. No prompt is submitted automatically. The planning prompt includes your saved optical specifications, or says that a 150 mm aperture is assumed, the current draft’s catalog names, local observing times when available and sky estimates. It excludes coordinates, site names, equipment labels and log entries. Preview it before sharing with a chat provider. GitHub serves the public files. Saved sites, lists, equipment and notes use browser storage. Clearing site data removes them. Plan links contain target names. Equipment links contain the proposed setup, including any labels. Both open a review screen. The fragment is cleared from the address bar after opening.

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

Serve the static site from the repository root with `python3 -m http.server 8791 --bind 127.0.0.1 --directory docs`. Open [the preview](http://127.0.0.1:8791/). Update the release in `docs/sw.js`, the matching script and stylesheet queries in `docs/index.html` and the `assembly.js` import in `docs/app.js` when changing the site. Sky brightness files are read from `../sky-dot-light/`, beside the site. Keep catalog ordering aligned with the firmware.

After publication, set the `kode-listing` meta tag in `docs/index.html` to the verified public listing URL and update the offline release. The install guide then links directly to the listing and skips the local file check. Keep it empty during testing and marketplace review.

For a loopback test, the optional private binary goes in `docs/local-build/skyhopper-23.bin`. This folder is ignored by Git. Keep it out of any deployment or archive. The preview checks the bytes against the SHA-256 of the 00.00.23 build before enabling the download. The service worker excludes device software. Never expose the preview directory over the network while the private file is present.

The browser and MCP tool share [equipment.js](docs/equipment.js). Regenerate the published schema from the repository root with `node -p "JSON.stringify(require('./docs/equipment.js').schema,null,2)" > docs/equipment.schema.json` after changing the format. The MCP tests check that it stays in sync.

With Playwright and its Chromium browser available, create `build-sim/` and run each script in `test/` with Node. The browser tests simulate Bluetooth. Run `npm test` in `mcp/` for the stdio integration test.

[Source and data credits](docs/NOTICE.md) · [GPL v3](LICENSE)
