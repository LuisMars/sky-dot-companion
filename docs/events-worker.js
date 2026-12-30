// SPDX-License-Identifier: GPL-3.0-only
// Works out a year of events away from the page, which would freeze on a phone for a second.
'use strict';
importScripts('astronomy.browser.min.js','events.js'+self.location.search);
const calendar=makeEvents(Astronomy);
// ranges is a list of {site,from,days}. key says which question this answers.
onmessage=({data:{key,ranges}})=>postMessage({key,events:ranges.flatMap(range=>calendar.year(range))});
