---
kind: game
engine: three.js
---

# Small Magic

Staff magic in a painted meadow, in two ways.

- **The duel:** one wizard against one, with another player on Patch (a friend by a link, or a quick match) or
  against a rival the game makes. Lightning, fire, a ward, a wall of stone, an explosion, frost and a dash; best of
  three rounds.
- **The sandbox:** alone, with fourteen spells, from a fire bolt to a tornado, a black hole, the stopping and winding
  back of time, the Cleave, a line drawn across the view that cuts everything along it, and Gather, which stands
  a bead before the sun and draws the meadow up to it into a ball of rock that falls when it is let go, and Zenith,
  which makes a sun over the staff, carries whoever cast it into the sky and is thrown at where they look; a hamlet whose
  buildings and trees really come apart; and ground that breaks with them: an explosion leaves a crater that stones come to rest in, the Cleave
  leaves a small ravine where it meets the meadow, and on the hill at the north end it takes the whole top off:
  that slides away with its grass still on it and breaks into blocks that can be climbed,
  cut again and blasted. R puts it all back.

The world is drawn by code: there are no models or textures in it. What is painted or recorded: the spell
medallions and the frame of the life bar, the wizard every player is seen as, the music, and recordings laid
over the sound. **The wizard and the recordings are not in this repo** (below); without the wizard a copy of it is
the sandbox alone.

![The explosion being gathered over the keep](docs/rune-circles.jpg)

## Playing

The duel:

| | Keyboard and mouse | Controller |
| --- | --- | --- |
| Move, aim | WASD, mouse | left stick, right stick |
| Jump, and again in the air | Space | bottom button |
| Dash (upward with jump held) | Shift | right trigger |
| Lightning (tap), fire (hold for more) | left button | right shoulder |
| Ward | right button | left trigger |
| Wall of stone | F | left of the four |
| Explosion | Q, or press the wheel | top of the four |
| Frost (hold) | E | left shoulder |
| Change the view | V | press the right stick |
| Menu (the fight goes on against another player) | P | Start |

The sandbox:

| | Keyboard and mouse | Controller |
| --- | --- | --- |
| Move, look | WASD, mouse | left stick, right stick |
| Cast (hold for more) | left button | right trigger |
| Change spell | 1 to 0, -, =, [ and ], or the wheel | shoulders |
| Dash (upward with jump held) | Shift | right one of the four |
| Sprint, jump | Shift held on, Space | press the left stick, bottom button |
| The Cleave (spell 9) | click to stop time, then drag a line and let go; right button to put it away | right trigger, then right trigger held and the right stick; left trigger |
| Gather (spell 0) | face the sun and hold; let go and it falls | right trigger held; let go |
| Zenith (the - key) | hold: a sun grows, then you are carried up; look where it should go and let go | right trigger held; aim with the right stick; let go |
| Ward (=) | hold left mouse and paint connected hexagons in front of you; let go to place the shield | right trigger held; aim with the right stick; let go |
| Purple ([) | hold to charge; let go to fire straight ahead | right trigger held; let go |
| Malevolent Shrine (]) | hold to charge, release to open; press again to close | right trigger |
| Reset the meadow | R | hold the top one of the four |
| Pause | P | Start |

What is shown on screen follows what was last used: the keys and mouse, or the controller's own marks. Menus work
with either. Two players need Patch (rooms are Patch's: `src/net.js`), so a match is tried there, on a version's
test link; locally the title offers practice and the sandbox.

Fire and wind are gathered while held and thrown when let go. Frost and growth pour for as long as they are held.
The explosion is held until it goes; the singularity stays open while held; the tornado follows where you aim.
Time: a press stops everything where it is (you walk on); held, time winds back and what was broken mends; a press
lets it go again from there.
M turns the sound on and off. Settings (in the title's menu and the pause menu) has a slider for how loud all of it
is and one for how fast the mouse turns the view, both kept from one visit to the next, and puts all of itself back
as made.

Settings also has Quality: auto, low, medium or high. It is how much of the meadow a machine is given to draw: the
picture's size and smoothing, how many of the trees' leaves and the blades of grass, how fine the shadows are and
how often they are made (`src/quality.js`). High is all of it. At auto, which is how it is made, the game finds the
measure for itself while it loads: it draws some frames at high, times them, and steps down while they take too
long (under a second on a slow machine). Where that gave less than high it says so once, small, as play begins.
It can be changed at any time, and changes at once. For looking into it the address can say: `?q=low`, `?q=medium`,
`?q=high`, and `?qv=leaves:0.5,shadow:2048` to set single things.

And Settings has Frame rate: shown, a small count of the frames in a second stands in the corner under Reset. As made
it is hidden.

## For agents: read this before changing or publishing it

**Two things the published game has are not in this repo: the wizard, and recordings laid over the sound.**
`MISSING_ASSETS.md` has both in full; in short:

- **The wizard** (`public/people/`): a figure and 16 recorded moves from Mixamo, free to use in a game but not to
  pass on as files. **Without him there is no duel:** the page opens as the sandbox and says so at the foot of its
  first screen. To get him the person must sign in to Mixamo themselves and download 17 files; then
  `blender -b --factory-startup -P tools/wizard.py -- mixamo/raw public/people` makes the game's file. Never commit
  `mixamo/` or `public/people/`.

**The sound has two parts, and only one of them is in this repo.**

- **In the repo:** the sound is built in layers in `src/sound.js`. The first spells, footsteps and the meadow each
  have a part made in code, and five footsteps on grass (`public/sfx`, CC0) are here too, so a fresh copy plays and
  sounds in those, with nothing added. What came later (the Cleave, Gather's and Zenith's effects, a duel's sounds, the menus') is
  recordings alone, and silent without them. The music (`public/music`, CC BY 4.0) is here.
- **Not in the repo:** the published game also plays 68 recordings from the Sonniss GDC Game Audio Bundles, which make
  it sound far fuller. Their licence lets a game use them but does not let anyone pass the files on, so they are left
  out, and `.gitignore` keeps them out.

To get them, **ask the person first** (it downloads about 900 MB from Sonniss's official mirror), then:

```sh
node tools/sounds.mjs fetch    # downloads the 68 recordings and cuts them into public/audio (needs ffmpeg)
node tools/sounds.mjs check    # lists every sound file as ok or MISSING; exits 0 when all are there
npm run build
```

Rules: never commit `public/audio/*.ogg` or `sonniss/` to a repo others can read; a game you publish may play them;
say so in its credits and don't call its sound CC0 or CC BY. `MISSING_ASSETS.md` has the reasons, every recording by
name with what it is for, and how to swap in your own. Open the game with `?bare` to hear it without them.

## Building and running

```sh
npm install
npm run build      # writes dist/, with the licence files and the list of recordings that are there
npm run serve      # serves dist/ at http://127.0.0.1:5550/
```

Node 20 or later. `dist/` is what is published: `index.html` at its top, every path relative, nothing from other hosts.

## How it is made

| Where | What |
| --- | --- |
| `src/main.js` | the page: loading, the title and its menus, the one clock, pause, what is drawn each frame |
| `src/duel.js`, `src/duel-hud.js`, `src/net.js` | the duel: its rules, both wizards and the rival's mind; what is shown of it; another player over Patch's rooms |
| `src/wizard.js`, `src/wall.js`, `src/stroke.js` | the figure and how his moves are mixed; the wall of stone; lightning |
| `src/menu.js`, `src/pads.js`, `src/music.js` | the menus, a controller's marks, the title's music, Gather's choir and Zenith's anthem |
| `src/quality.js` | the measures of quality (low, medium, high) and what each is made of; `regrade` and `findGrade` in `src/main.js` change it and find it |
| `src/meadow/world.js`, `src/structures.js` | the meadow, its trees, and the hamlet built piece by piece; `world.dig`, `gash` and `cap` are the ground being dug, a ravine cut and a hilltop taken off; `world.slide` moves what was taken off, as blocks worked out by hand, not by the engine; grass rides them (`PLACE` in `src/grass.js`) |
| `src/spells.js` | casting; `blast.js`, `hole.js`, `twister.js`, `cleave.js`, `gather.js`, `zenith.js`, `ward-brush.js`, `purple.js`, and `shrine.js` implement the explosion, singularity, tornado, Cleave, Gather, Zenith, drawn ward, Purple, and Malevolent Shrine |
| `src/giant.js`, `src/landmarks.js` | the sleeping Colossus boss and the destructible sandbox landmarks |
| `src/time.js` | the spell of time: what is written down as the world runs, and how it is put back |
| `src/fire.js`, `src/flames.js`, `src/billows.js`, `src/fx.js` | fire that spreads, its flames, an explosion's billows, and every particle |
| `src/ruin.js`, `src/physics/`, `vendor/three-avbd` | destruction: what breaks, the engine that works it out, and what rests until it is touched; where the ground is dug its solid floor is laid again as tiles (`relay`), and sods and clods are thrown out as pieces (`heave`) |
| `src/sound.js` | all sound: spells, fire, footsteps, the place, and how it answers what is done to it |
| `src/staff.js`, `src/sigil.js`, `src/page.js`, `src/hud.js` | the staff, the rune circles, the finishing pass over the picture, and the spell bar |

Address flags, for looking at one thing: `?sandbox`, `?bot=0..1` (the rival's skill), `?asleep` (he stands still),
`?rules=<name>` (`SETS` in `src/duel.js`), `?first` (first person), `?bare` (no recordings), `?nosound`, `?noruin` (nothing to break),
`?shot` (nothing drawn over the picture), `?capture` (no clock: `window.lab.step(dt, n)` advances it).

## Tools

All run the built page in a headless, muted browser that never takes the mouse (`CHROME` names the browser to use).

| | |
| --- | --- |
| `tools/cast.mjs` | casts spells with the clock stepped by hand, for stills and films; `--sound` puts the sound on the film |
| `tools/hear.mjs` | writes down what would be heard, with no sound card: a WAV, a picture of it, loudness by the second |
| `tools/gaps.mjs` | plays in real time and reports any frame slower than 30 ms, and any error |
| `tools/screens.mjs` | a still of each screen: loading, title, playing, paused |
| `tools/scene.mjs` | plays a list of casts and writes down every change of state (what fell, what broke): for checking a sequence, above all time wound back and let go. Needs `npm run serve` |
| `tools/firebench.mjs` | keeps one patch alight and takes stills from 45 m to inside it: where fire is judged. Needs `npm run serve` |
| `tools/sounds.mjs` | the recordings: `fetch`, `check`, `cut`, `list` |
| `tools/wizard.py`, `tools/portrait.mjs` | make the wizard's file from Mixamo's (Blender), and take his portrait |
| `tools/duel-check.mjs`, `rules-check.mjs`, `wall-check.mjs`, `move-check.mjs`, `pad-check.mjs` | play the duel by its rules, headless, and say what happened. Need `npm run serve` |
| `tools/rig.mjs`, `tools/duel-net-check.mjs` | two players on one PC, and a check of a whole match between them. Only for those with a checkout of Patch's own game host (`PATCH_REPO`) |
