# Pennant Maker

Design team pennants on seven background templates: **Vintage Baseball** (diagonal stripe pairs), **Edge Trim**, **Split Two-Tone**, **College Bands**, **Gridiron**,
**Vintage Hoops** (80s NBA corner wedges + accent stripes) and **Vintage Hockey** (80s NHL inset
wedges, center stripe and logo medallion). Every part can be edited on its own:
the felt, the two-tone spine and its stitching, the ties, the 4 stripes (mirrored A B / B A
by default, staggered A B / A B optional), up to 2 league/conference stamps, the primary
mark, two wordmark lines, extra text and a maker's mark.

## Run it

- **Desktop:** `dist/Pennant Maker 0.1.0.exe` (portable, no install). For development: `npm run desktop`.
- **Web:** double-click `Start Web App.bat`, or run `node server.js` and open http://127.0.0.1:5178

Both need internet access for fonts and logo lookups.

## Modes

- **Automatic:** search a team. Colors, logo, league and conference stamps and the wordmark are filled in.
- **Guided:** a 10-step walkthrough, one part per step, each starting from a suggestion.
- **Manual:** every setting for every part. Click a part on the pennant to jump to it, and drag logos and text to move them.
- **Bulk:** a CSV (download the template from the Bulk tab) plus optional logo files. Produces a ZIP with flat PNGs, SVGs, felt PNGs, aged PNGs, the saved designs and a contact sheet.

**Use logo colors.** Upload a logo and its colors show as chips beside it, with a **Use logo colors** button that
recolors every part from them (primary, secondary and a third color; Undo goes back, and locked colors are kept).
It is under the logo in Manual (Primary mark) and in Team colors. In Automatic's "Or use your own team" card the
colors fill in from the logo as soon as it is uploaded, unless you have already picked colors by hand.

## Fonts

233 font styles from 161 Google Fonts families, grouped in the picker (Condensed & gothic, Sans, Block & athletic,
Serif & slab, Script, Retro & pixel) with a filter box. Includes all League Gothic widths (Regular, Semi-Condensed,
Condensed, each with italic) and the full Inter Tight range (Regular to Black, with italics). The catalog lives in
`app/js/fontlist.js`; fonts are embedded into SVG/PNG exports automatically.

## High school logos

High schools aren't in the team databases. The team search and the logo **Find** panel link to MaxPreps
(national directory of US high school teams): find the school, copy the logo's image address and paste it into
**Link** (or the "logo link" field when using your own team).

## Outputs

Flat vector (SVG, fonts embedded), flat PNG, felt mockup PNG (beige wall or transparent), bead / cross-stitch chart. The preview has two styles, Flat and Felt; Effects (Aged for now) layer over either and ride along in image exports.

**Point left** (next to Aged) turns a pennant around so it hangs from the right and points left, for a pair facing each other. The felt, spine, drape and wear are mirrored; the logos, lettering and stamps move to their mirrored spots but still read the right way round. Dragging parts works as usual.

## Championship banners

The **Pennant | Banner** switch at the top turns the app into a championship banner maker. Banners use the same
team lookup, colors, logos, wordmarks, fonts, layers, swap buttons and auto-fit as pennants.
- Shapes: swallowtail, straight bottom or pointed bottom. Backgrounds: Rafter (team-color felt with a two-line trim),
  Two-Tone (team-color block behind the logo) and Varsity Stripes (stripes down both sides).
- Lettering: the team name (or its wordmark) under the logo, a top line from the league (SUPER BOWL, WORLD SERIES,
  STANLEY CUP, NATIONAL...), CHAMPIONS, and a list of championship years that lines itself up in rows and shrinks to
  stay above the bottom edge. Change any of it in Automatic → Banner lettering or under Manual.
- A top sleeve with stitching, a hanging cord and a wooden rod. Felt, Aged, print PDF (12 in to 6 ft tall),
  tiled home print and cut files all work for banners.
- Bulk: set `template` to `rafter banner`, `two-tone banner` or `varsity banner`, and fill the `kicker`, `title`,
  `years` (separated by `;`) and `shape` columns.
- Switching back and forth keeps each product's own lettering.

## Where logos come from

Nothing is bundled. Logos are fetched on demand, held in memory, and only stored inside design files you save yourself.
1. Your uploads or pasted image links (any site, including SportsLogos.net, works by link)
2. ESPN team feeds: pro leagues, NCAA, major soccer leagues (colors and logos)
3. TheSportsDB: worldwide teams. The free test key is limited. A premium key can be set with
   `localStorage.setItem('pm_tsdb_key', 'YOUR_KEY')` in the browser console.
4. Wikimedia Commons: league, conference and association logos (the stamp **Find** button)
5. Logopedia (logos.fandom.com): logo histories by year. Set **Logo era → Vintage** and a year in Automatic or
   Guided mode (or an `era` column in bulk) to get the logo a team used that season, colors taken from that
   logo, and optionally the team name from that year (1980 Kings → Kansas City Kings). Vintage search also
   finds defunct teams (Whalers, Nordiques, North Stars). The logo **Find** button shows the full history.
6. Wikipedia: minor-league, defunct, arena, indoor and lower-level teams in every sport (MiLB, AHL/ECHL/IHL,
   CBA, Arena Football/af2, USL and more). Every search includes it; picking a result reads the team's infobox for
   its logo, colors, league, years and city, and the league's own logo becomes the stamp. Minor-league hockey,
   basketball and football teams get the matching background.
Team wordmarks: when a team's own lettering is found (Wikimedia Commons, then TheSportsDB) and reads on the felt,
Automatic and Guided put it in place of the big text line and hide the small line. A felt-coloured edge is added when
the background behind it is dark. Turn it off with "Use the team's own wordmark" in Automatic, or untick
**Image instead of text** under Wordmark line 2. With no wordmark, the default lettering is the clean style
(Oswald Medium over Bebas Neue).

7. Link-outs for anything still missing: Fun While It Lasted (funwhileitlasted.net, a defunct-teams database)
   and SportsLogos.net. Drag the logo onto a slot or paste its image address under **Link**.

Logos are fine for mockups and personal use. Selling pennants that carry them needs a license.

## Adding background designs

Templates live in `app/js/engine.js` → `PM.TEMPLATES`. Part rendering reads its geometry from there.

## Note for rebuilding the .exe

On Node 26, Electron's own unzip step stalls during `npm install`. If `node_modules/electron/dist/electron.exe`
is missing, unzip `%LOCALAPPDATA%\electron\Cache\...\electron-v33.4.11-win32-x64.zip` into that folder and
write `electron.exe` into `node_modules/electron/path.txt`. Then `npm run build:win`.

## Posters

A third product behind the **Pennant | Banner | Poster** switch: 2:3 portrait posters in two 80s house styles.

- **Color Frame:** a team-color border, the name in capitals across the top (Jost Medium, classic poster gold when it reads), a thin keyline round the photo, corner logos bottom right.
- **Classic White:** white paper, the name in a serif at the top left (EB Garamond), the team logo top right, a white script signature across the photo, a small league logo and an italic caption along the bottom.

Add a photo (upload, or drop it anywhere on the poster). It is shrunk to 2000 px and always fills its box; Photo → Zoom / Left-right / Up-down frame it. Automatic takes a name, signature and caption, and a team lookup fills the colors and logos. Print sizes run from 8 x 12 in to 24 x 36 in; felt views, felt cut files and bead charts are hidden for posters. Use your own photos or ones you have the rights to.

Posters also come **wide** (landscape, for sideways action shots and team pictures), and the team logo can sit in its usual spot, **see-through in a corner of the photo**, solid in a corner, or not at all (Automatic → Team logo; Manual → Team logo → See-through and the corner arrows).

## Trading cards

A fourth product behind the **Card** switch: 2.5 x 3.5 in cards (5:7) using the same photo tools as posters. The name sits on a team-color band, with the position, team name, team logo, an optional league logo and an optional set logo of your own.

- **Wood Grain '87 (baseball):** the default. A wood-grain border made from noise, the team logo in a white circle at the top left, the name on a team-color plank.
- **Parquet Floor '87 (basketball):** the same card on a gym-floor border. Automatic picks it for basketball teams.
- **Silver Arch (late-80s hoops):** brushed silver, the photo arched across the top, a team-color name band.
- **Clean White (late-80s premium):** white border, a thin team line round the photo, a team-color name bar.

Print sizes: trading card (2.5 x 3.5 in), jumbo (5 x 7 in) and display (7.5 x 10.5 in), each with bleed and a cut line.

### Schedule and game-day posters

Two more poster styles:

- **Schedule Poster:** team color, the logo and team name up top, a season line, and every game on a paper panel (date, VS or @, opponent with their logo, time), with home games shaded. One column for short seasons, up to three for 80+ games. The games come from the **Schedule** switch (below).
- **Game Day Poster:** a big photo, GAME DAY, your logo VS (or @) theirs on matching discs, the date and time, and the place. Pick any game from a loaded schedule to fill it in, or type the opponent and use Find for their logo.

## Schedules

The **Schedule** switch opens a schedule poster with a game editor. Load a team's schedule or build one:

- **From ESPN:** pick a pro or major college team and its current season loads with opponent logos. The season menu goes back as far as ESPN has schedules (NFL and NBA from 1995, college football from 2000, college basketball from 2002-03, other leagues from 2002). A past season shows each result (`W 99-46`, `L 75-79`, `Canceled`) instead of the start time.
- **By hand:** one line per game: date, VS / @ (click to switch), the opponent's logo (click + to upload one), opponent, and time or result. **+ Add game** picks the next week's date, **Sort by date** puts them in order, and **Find opponent logos** looks each opponent up (ESPN for the same league, the high school directory, then Wikipedia).
- **From a file:** **Import calendar (.ics)** (MaxPreps, team and league sites offer one) or **Import spreadsheet (.csv)** with date and opponent columns (home/away and time or result are optional).
- **As text:** paste a schedule, one game per line: `Fri Sep 5 | vs | Central | 7:00 PM`, `Sep 12 @ North 7pm`, `9/19 South Tigers 7:30 PM`, or rows copied from a schedule table. A score after the opponent (`W 21-14`) goes in the time column.

**Save to My schedules** keeps a schedule (with its logos) in this browser, one per team and season; pick it from **My schedules** to load it into any schedule poster again. **Download calendar (.ics)** gives a file phones and calendar apps can import (timed games as 3-hour events, others all day with the result in the notes), and **Download spreadsheet (.csv)** a table to edit and import again.

## Conference plaques

The **Plaque** switch puts every school's pennant from one conference season on one board, like a wall plaque.

1. **Find a conference season:** type the conference (`Big East`, `ACC`, `Pac-10`…), the season (`1988-89`, `88-89` and `19 8889` all work) and the sport, then **Find the schools**. The schools come from Wikipedia's standings for that season, in standings order; each pennant is built from ESPN or the school's Wikipedia page, with the logo and team name from that season when a logo history is known ("Syracuse Orangemen", "St. John's Redmen"). The conference logo from that season goes on both sides of the brass nameplate.
2. **Schools:** check the list. Add a school (search, or several by name), remove, reorder, or **Edit** one in the full editor and click **Done** to put it back.
3. **Direction:** every pennant hangs left-aligned pointing right, or right-aligned pointing left. Click the arrow box at a pennant's spine on the preview (or its ▶ / ◀ button in the list) to turn it around. **Face in**, **Face out**, **All point right**, **All point left** and **Alternate rows** set them all at once.
4. **The plaque:** title lines, lettering, the brass plate and logos, the board (walnut, felt in a wood frame, a wall, white or see-through), felt or flat pennants (aged optional), columns, order, length, overlap, which pennant sits in front, and the board's shape.
5. **Download:** the plaque as PNG (best quality) or JPEG (a tenth of the size), 2400 to 4800 px wide, or a ZIP with the plaque, every pennant on its own (pointing its way) and the plaque file. **Save plaque** / **Open plaque** keep it as a file; the current plaque also stays in the browser.

## High school directory

Automatic's team search includes every US high school (a **High schools** checkbox, on by default): 27,133 schools, searchable by name, town or mascot, typo-tolerant ("Starkvile"), and narrowed by a state at the end ("jackson ms"). Picking one builds the pennant from the school's colors, team name and logo; a school with no logo on file gets a felt monogram in its colors, and a school with no team name uses its own name.

Data (`app/data/schools.json`, served gzipped; rebuilt with `python -I tools/schools/build_schools.py`):

- **NCES**: open regular public schools teaching 12th grade (2024-25) and private schools through 12th grade (Private School Survey 2021-22). Schools inside detention and treatment facilities are left out.
- **Wikidata + Wikipedia**: NCES IDs link about 11,800 schools to their articles; team names and colors come from the article infobox. Mississippi private schools are also found by name and town.
- **State associations**, Mississippi first: the MHSAA directory (mascot, colors, classification and each school's uploaded logo) in `tools/schools/data/`. MAIS is next.
- **Logos** come only from free Wikimedia Commons files and the schools' own association uploads; schools' non-free Wikipedia logos are not used. A school's own upload (with the Enterprise version) will be the only "verified" source. MaxPreps is not used.
