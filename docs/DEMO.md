# CivicMind static demo

A server-free build of the CivicMind interface, used to show the platform
without Docker: the admin overview, the city map with clusters, the review
queue, a report detail page with the AI classification and the priority
breakdown, and the analytics view. Arabic RTL by default, English with the
header switch.

Data is a baked snapshot of the Minya pilot seed (216 reports, six categories).

The page is split across four files in this folder and they must stay together:
`index.html`, `data.js` (the baked dataset), `app.js` (the interface) and
`leaflet.js` (the map library). Open it through GitHub Pages:
https://abdallahrady.github.io/civicmind/
