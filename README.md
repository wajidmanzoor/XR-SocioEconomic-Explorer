# XR SocioEconomic Explorer

A control room for world data. Choose up to four fields, regions, dates and a chart type for each field, then launch them into one 3D room. It runs in the browser with a mouse or touch.

**What works now**

- 20 World Bank fields for 217 countries, 1960 to 2025
- Up to six charts at once: globe, bar city, lines and ranking for one field; bubbles, paths, a two-way globe and mirror bars for two; a 3D bubble space for three or four
- A library of 100 stories, short films in which six charts play together (four on a phone, two at a time). Drag the play bar to any year, change the speed, or have the captions read aloud. Every event links to an article.
- One timeline plays every chart, and pointing at a country lights it up in all of them
- Exact values on hover, one sortable table, and links that reopen the same room
- Choose a country to see the five most similar to it in the fields on show
- Download the figures as CSV, with a ready-made citation and BibTeX
- View in your room (Android phones with ARCore), a camera background on other phones, and VR headsets with a pointer and a control panel

## Run it

The page loads files, so it needs a small web server:

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

VR, room view and the camera only work on `https://` or `localhost`. To try them on an Android phone before publishing, connect it by USB, open `chrome://inspect/#devices` in Chrome on the computer, forward port 8000, and open http://localhost:8000 on the phone.

## Files

```
index.html             the page
src/main.js            control desk, chart headings, linked highlighting
src/scene.js           the stage: where charts stand, dragging, zooming, headset
src/charts/            one file per chart type
src/stories.js         story library, film player and play bar
src/voice.js           reads captions aloud with the browser's own voices
src/xr.js              room view, camera background, headset pointer and panel
src/research.js        similar countries, CSV and citations
src/data.js            loading, missing values, colour and height scales
src/state.js           the visitor's choices, kept in the page address
data/                  one file per field, the country list and the map
data/stories.json      the 100 stories: one per line, events and dates only
scripts/build_data.py  downloads the data again
scripts/stamp.py       run after any change in src/ or data/, so browsers do not mix old and new files
vendor/                libraries and fonts, stored here so the site has no outside dependencies
classic.html           the original chart, with click-to-hide fixed
```

## Data

`python3 scripts/build_data.py` rebuilds every field and stops without writing anything if a field looks broken. Run it whenever you want newer figures.

- Fields: World Bank, World Development Indicators, CC BY 4.0
- Country shapes: Natural Earth, public domain, through the `world-atlas` package. `data/world.json` has World Bank country codes added.
- Missing values stay missing and are never shown as zero. The globe may use a value from up to five years earlier, and names that year.

## Stories

To add one, add a line to `data/stories.json` with an `id`, a `title`, a `theme`, `places` (country codes), two `fields`, the years `from` and `to`, and its `beats` (a `year`, a `text` and a `source`, which is the title of a Wikipedia article). `unconfirmed` marks a year that was not found in the article's title, summary or introduction. Write only events and dates. The player reads every figure from the data.

The captions are a draft. A historian should check them before the site is promoted.

Libraries: A-Frame 1.8.0 (MIT), D3 and topojson-client (ISC). Fonts: Jost and Barlow Semi Condensed (SIL Open Font License).
