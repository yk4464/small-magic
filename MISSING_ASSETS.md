# What is not in this repo

**In one line:** two things the published game has are left out because their licences do not let anyone pass them
on as files: the **wizard** (without him there is no duel, only the sandbox) and the **recordings** (without them
the first spells still sound, more plainly, and what came later is silent). Both can be got again, free. Ask the person before either.

| | Without it | To get it |
| --- | --- | --- |
| The wizard and his moves (`public/people/`) | No duel, no menu: the page opens as the sandbox and says so at the foot of its first screen | The person signs in to Mixamo and downloads 17 files; then one Blender command. [The wizard](#the-wizard), below |
| 68 recordings (`public/audio/`) | The first spells, footsteps and the meadow are only their part made in code; the Cleave, Gather's and Zenith's effects, a duel's sounds and the menus' are silent | `node tools/sounds.mjs fetch` (about 900 MB down, 10 MB kept). [The recordings](#the-recordings), below |

Rules for both: they are **not in this repo** and `.gitignore` keeps them out; **never commit them** to a repo other
people can read, and never upload them anywhere as files of their own; a game you publish **may** contain them.

## The wizard

Every player in a duel is seen as one figure: a wizard from Mixamo (Adobe), with 16 of Mixamo's recorded moves. The
game puts the staff in his hand, closes his fingers on it, lights him as the meadow is lit and mixes his moves
itself (`src/wizard.js`); only the figure and the recordings of the moves come from Mixamo. Mixamo's terms let anyone
use them in a game, free, and do not let anyone pass them on as files.

### Getting him

1. **Ask the person.** Mixamo (https://www.mixamo.com) is free but needs an Adobe account, and only the person can
   sign in to it. An agent cannot do this step for them; it can do everything after it.
2. In Mixamo, under Characters, choose **Ch39_nonPBR** (an old wizard: bald with a topknot, white beard, dark clothes). Download
   him as he stands, arms out: format FBX, with skin. Save it as `mixamo/raw/Ch39_nonPBR.fbx`.
3. With him still chosen, download these 16 moves, each as FBX at 30 frames a second, into `mixamo/raw/`, named as
   here (capitals do not matter). All are in Mixamo's "Pro Magic Pack", which downloads as one zip of more moves
   than these; the extra ones are ignored.

   | File in `mixamo/raw` | What the game makes of it |
   | --- | --- |
   | `Standing Idle.fbx` | standing |
   | `Standing Walk Forward.fbx`, `... Back.fbx`, `... Left.fbx`, `... Right.fbx` | walking, each way |
   | `Standing Run Forward.fbx`, `... Back.fbx`, `... Left.fbx`, `... Right.fbx` | running, each way |
   | `Standing Sprint Forward.fbx` | a dash |
   | `Standing Jump Running.fbx` | off the ground |
   | `Standing 1H Magic Attack 01.fbx` | a spell thrown at once: fire, lightning |
   | `Standing 2H Magic Attack 01.fbx` | a spell gathered: the explosion, a wall raised |
   | `Standing Block Idle.fbx` | the ward held up |
   | `Standing React Small From Front.fbx` | struck |
   | `Standing React Death Backward.fbx` | fallen |

4. Make the game's file from them with Blender, run without its window (made with Blender 5.2):

   ```sh
   blender -b --factory-startup -P tools/wizard.py -- mixamo/raw public/people
   ```

   It writes `public/people/wizard.glb` (about 4 MB) and `wizard.json`, and prints `MISSING moves the game plays`
   if a file is not there or is named differently.
5. `npm run build`, then `npm run serve`, then `node tools/portrait.mjs`: it takes his portrait for the duel's life
   bar from the game itself, into `public/people/portrait.webp`. Build once more.

Then the page opens on the title, with the duel. `node tools/duel-check.mjs` plays a round to check it.

### Another figure

Any figure rigged by Mixamo, with the same 16 moves downloaded for it, should do: name it in `FIGURE` at the top of
`tools/wizard.py`. Nobody has tried one. The staff's place in his hand and the fit of his fingers are worked out
from his skin, so look at his grip afterwards (`node tools/wizard-look.mjs --views hand1,hand2`). A figure of your
own with other moves needs its moves named in `MOVES` in `src/wizard.js`, and the moments of each cast set beside it.

## The recordings

The game's sound is built in layers (`src/sound.js`). The first spells (the fire bolt, the explosion, the tornado, the
black hole, time stopped and wound back), footsteps and the meadow's own air each have a part made in code, which is in
this repo, and five footsteps on grass that are CC0 are in `public/sfx`. So a copy of this repo sounds, with nothing
added, in those.

What came later has no part made in code and is silent without the recordings: the Cleave, Gather's and Zenith's effects (their
music is music, and is here), a duel's lightning, ward, wall of stone and hits, and the menus' sounds.

The published game also lays **68 recordings** over those parts, cut into the 105 small files listed below. They come
from the Sonniss GDC Game Audio Bundles. Their licence (https://sonniss.com/gdc-bundle-license/) lets anyone use them in
a game, free, with no credit needed, but does not let anyone pass the recordings on as files. Say in your game's
credits that its sound uses Sonniss recordings, and don't call its sound CC0 or CC BY.

The music is not one of them: the title's three pieces, Gather's choir and Zenith's anthem are CC BY 4.0, are in this repo
(`public/music`), and are credited in `public/CREDITS.md`.

### Getting them

1. **Ask the person first.** It downloads 68 files, about 900 MB, from `ftpmirror.your.org`, Sonniss's official mirror.
2. Run `node tools/sounds.mjs fetch`. It needs Node 20 or later, and ffmpeg with libvorbis on the path. It puts the
   recordings in `sonniss/`, skips any already there, and cuts them into `public/audio` (about 10 MB).
3. Run `node tools/sounds.mjs check`. It names every file and says `ok` or `MISSING`; it exits 0 when all are there.
4. Build (`npm run build`). The build lists what is in `public/audio`, and the game asks only for what is listed.

To hear the game as it is without them, open it with `?bare` on its address.

If the bundles are already on the PC, point at them instead of downloading: `SONNISS_DIR=<folder> node tools/sounds.mjs`,
where `<folder>` holds `<year>/<library>/<file>` as named below (several folders: joined as PATH is).

### Using other recordings

Any recording of the same kind of thing will do. Put it at `public/audio/<name>.ogg` under the name in the first
column, and build. Each row says what the sound is for, so that a replacement can be chosen to fit.

### Every recording

| Files in `public/audio` | What it is | Bundle | Library | Recording | Part used |
| --- | --- | --- | --- | --- | --- |
| `boom.ogg` | A large explosion, close: the body of the blast | GDC 2017 | Gamemaster Audio -  Explosion Sound Pack | explosion_large_08.wav | all of it |
| `deep.ogg` | A deep explosion: the weight under the blast | GDC 2020 | Stefano Cremona - Explosions | DeepExplosion02.wav | all of it |
| `tail.ogg` | A big explosion with a long tail: what rolls on after the blast | GDC 2020 | Stefano Cremona - Explosions | BigExplosion02.wav | 13 s from its first sound |
| `far.ogg` | A distant blast: the blast come back from the hills | GDC 2018 | Lukas Tvrdon - Distant Blast | Distant Blast 38.wav | all of it |
| `fireball.ogg` | A large fire taking: the ball of fire | GDC 2018 | Gregor Quendel - Designed Fire | Designed Fire - Impacts - Large, ignition 03.wav | 10 s from its first sound |
| `rubble.ogg` | A slide of crumbling rock: a wall coming down | GDC 2017 | Mechanical Wave - Rock,Brick and Dirt - Part 02 | Crumbling Rock Slide_RBDII 07.wav | all of it |
| `bricks.ogg` | Brick, rock and gravel struck hard: masonry broken | GDC 2020 | PMSFX - Shattering Bricks | PM_SB_DESIGNED_IMPACT_116 Impact brick rock dirt gravel designed multi LFE.wav | all of it |
| `dust.ogg` | Rock and dust falling: what comes down afterwards | GDC 2020 | Bluezone - Tank - Explosion Sound Effects | Bluezone_BC0271_debris_falling_rock_dust_002.wav | all of it |
| `quake.ogg` | The ground shaking, steady and heavy: under the gathering and under the blast | GDC 2018 | Olivier Girardot - Guns & Explosions | Earthquake 3 - Big.wav | 10 s from 14 s in |
| `slam.ogg` | Something huge struck once: the weight of each circle, and of the blast | GDC 2016 | Game Audio Factory - GAFSFX01 - Dark Materials | GAF SFX01 - HORROR - Hammer Impact, huge.wav | 1.4 s from its first sound |
| `dark.ogg` | A dark designed impact with a low tail: more weight under the blast | GDC 2016 | 3maze - High Impact | med_dark_001.wav | all of it |
| `swoosh.ogg` | A burst of fire rushing past: power running into a circle | GDC 2018 | Gregor Quendel - Designed Fire | Designed Fire - Swooshes - Burst, evolving 34.wav | 2.4 s from 2.2 s in |
| `stress.ogg` | Timber and iron under great strain, groaning: a building being pulled apart | GDC 2019 | Rock The Speakerbox - Broken | BROKEN - DESIGNED - MINE SHAFT Wood Metal Stress Very Long 06.wav | a 17 s loop from 1 s in |
| `grind.ogg` | Rock grinding on rock, without end: stone carried round | GDC 2018 | Gregor Quendel - Designed Rocks | Designed Rocks - EVO19 - Texture - Filtered 4.wav | a 19 s loop from 1.5 s in |
| `gusts.ogg` | Hard gusts of wind on a mountain top: the body of a whirlwind | GDC 2018 | Discover Oregon - Wind and Storms | Wind Gusts 2016 Lookout Snow - Biggest Gusts Long.wav | a 33 s loop from 118 s in |
| `whistle.ogg` | Wind whistling softly through a gap: the voice of a whirlwind | GDC 2020 | Coll Anderson - Gentle Wind | EFX SD Wind Soft Whistling Gusts 04.wav | a 33 s loop from 20 s in |
| `firetex.ogg` | Fire rumbling, a steady texture: a whirlwind that has taken fire | GDC 2018 | Gregor Quendel - Designed Fire | Designed Fire - Textures - Rumbling, glitch.wav | a 27 s loop from 2 s in |
| `firewind.ogg` | Fire rushing in waves: the same, nearer | GDC 2018 | Gregor Quendel - Designed Fire | Designed Fire - Winds - Binaural, swoosh, waves 02.wav | a 11 s loop from 1 s in |
| `rush.ogg` | A fast stream: a whirlwind over water | GDC 2018 | Discover Oregon - Ocean and Stream | Streams 2014 McKenzie 1.wav | a 20 s loop from 3 s in |
| `ice.ogg` | Broken ice falling: a whirlwind that has taken frost | GDC 2016 | 3maze -  ICE BLOCK | debris_ice_001.wav | all of it |
| `stove.ogg` | A fire crackling in a stove: fire near at hand | GDC 2020 | Coll Anderson - Gentle Wind | EFX SD Fire in Metal Stove 03.wav | a 33 s loop from 10 s in |
| `iceburn.ogg` | Ice hissing and ticking as it is burnt: cold pouring | GDC 2016 | 3maze -  ICE BLOCK | burn_ice_001.wav | a 4 s loop from 0.1 s in |
| `ice2.ogg` | A weight smashed down on ice, and what falls: ice breaking | GDC 2018 | FLYSOUND - Ice Fury | IC0318 KETTLEBELL SMASH DEBRIS 02.wav | all of it |
| `ice3.ogg` | Ice struck with a big chisel | GDC 2018 | FLYSOUND - Ice Fury | IC0151 BIG CHISEL HIT DEBRIS 06.wav | all of it |
| `ice4.ogg` | Ice struck with a crowbar | GDC 2018 | FLYSOUND - Ice Fury | IC0271 CROWBAR HIT DEBRIS 12.wav | all of it |
| `icescrape.ogg` | A chisel scraped along ice | GDC 2018 | FLYSOUND - Ice Fury | IC0120 CHISEL SCRAPE DEBRIS 09.wav | all of it |
| `leaves.ogg` | A pile of leaves gathered up: leaves torn loose, things sprouting | GDC 2018 | Soundrangers - Foley Elements Foliage | leaves_pile_pick_up_04.wav | all of it |
| `creaks.ogg` | A tree creaking gently: wood growing | GDC 2018 | Discover Oregon - Wind and Storms | Creaks and Snaps 2017.03.20 - Gentle Tree Creaks.WAV | a 33 s loop from 60 s in |
| `grassy.ogg` | A breeze in tall grass: the meadow coming back | GDC 2017 | Hzandbits - Wind In Trees | Wind,Ext,Breeze,Grass,Tall,Rustle,Buffeting.wav | a 33 s loop from 20 s in |
| `treetops.ogg` | Wind in tree tops, with birds | GDC 2018 | Alexander Kopeikin - Quad ambience of Crimea in summer | 28 lake, high wind in tree tops, birds, daytime - QUAD XY LR.wav | a 33 s loop from 60 s in |
| `birds.ogg` | A summer evening on a hill: birds, insects, quiet air | GDC 2018 | Alexander Kopeikin - Quad ambience of Crimea in summer | 09 vineyard evening ambience, hill, very quiet, birds, crickets, take 2, ortf offset 5 m, front - ORTF.wav | a 33 s loop from 40 s in |
| `grassstep1.ogg` to `grassstep8.ogg` | Single steps on grass | GDC 2017 | Tovusound - Edward - Foleyart Collection Add-On Extended Footsteps | 169_Foley_Footsteps_Grass_Sneaker_Walk_Fast_Run_Jog_Close.wav | 8 single steps cut out of it |
| `stonestep1.ogg` to `stonestep8.ogg` | Single steps on a hard road: paving | GDC 2017 | Tovusound - Edward - Foleyart Collection Add-On Extended Footsteps | 015_Foley_Footsteps_Asphalt_Boot_Walk_Fast_Run_Jog_Close.wav | 8 single steps cut out of it |
| `dirtstep1.ogg` to `dirtstep8.ogg` | Single steps on dirt and gravel: the path | GDC 2019 | PMSFX - STEPS Dirt & Gravel | PM_SDNG_Stereo_Walk_Seamless_Loop_1.wav | 8 single steps cut out of it |
| `snowstep1.ogg` to `snowstep8.ogg` | Single steps in snow: ground that has been frozen | GDC 2019 | Studio 23 - Ultimate Footstep Collection | S23_SFX_Footsteps_Snow_Singles_Sequence.wav | 8 single steps cut out of it |
| `ashstep1.ogg` to `ashstep8.ogg` | Single steps on dry leaves: ground that has been burnt | GDC 2018 | Sounds Visual - Footsteps on Leaves | FX3280 Walking Faster Leaves Foley Foosteps.wav | 8 single steps cut out of it |
| `landstep1.ogg` to `landstep3.ogg` | Landing on two feet after a jump | GDC 2017 | Tovusound - Edward - Foleyart Collection Add-On Extended Footsteps | 289_Foley_Footsteps_Rocks_Sneaker_Jump_Land_On_Two_Feet_Close.wav | 3 single steps cut out of it |
| `lake.ogg` | Small waves at the bank of a lake | GDC 2019 | BlueZone - Lake Wave Sound Effects | Bluezone_BC0252_lake_wave_ambience_04.wav | a 33 s loop from 8 s in |
| `wind.ogg` | Wind in swells over open ground | GDC 2020 | Coll Anderson - Gentle Wind | EFX SD Design Wind Swells 03.wav | a 33 s loop from 20 s in |
| `hit.ogg` | A spell landing on the other wizard: the bright body of it | GDC 2020 | David Dumais Audio - Spells Magic 1 | Magic_Spells_Impact_Creation20.wav | all of it |
| `snap.ogg` | The instant of a spell landing: a short, dry blow | GDC 2020 | Shapeforms - Hit & Punch | PUNCH_DESIGNED_LIGHT_78.wav | all of it |
| `thump.ogg` | The weight under a heavy hit | GDC 2020 | Shapeforms - Hit & Punch | IMPACT_LOW_THUD_10.wav | all of it |
| `slain.ogg` | The hit that wins a round: a short burst of magic | GDC 2020 | David Dumais Audio - Magic Sound FX Pack 1 | Magic_Explosion_Short19.wav | all of it |
| `struck.ogg` | A spell landing on you: a heavy, dull blow | GDC 2020 | Shapeforms - Hit & Punch | PUNCH_PERCUSSIVE_HEAVY_06.wav | all of it |
| `frostbite.ogg` | Cold biting the other wizard: a held shimmer of ice | GDC 2020 | David Dumais Audio - Ice & Frost Magic 1 | Magic_Ambience_Ice05.wav | a 6 s loop from 7.6 s in |
| `wardhum.ogg` | A ward held up: a crystal glass singing | GDC 2017 | Raconteur Sound - Crystal Glasses- Tones and Drones | Crystal, Glass, Tall Narrow, Tone, Rubbing, Musical_01.wav | a 4 s loop from 5.9 s in |
| `wardup.ogg` | A ward going up: a short rush of air | GDC 2020 | David Dumais Audio - Air Magic 1 | Magic_Spells_Impact_Air24.wav | 0.9 s from its first sound |
| `wardhit.ogg` | A spell stopped by a ward: a blow of energy on it | GDC 2020 | David Dumais Audio - Electricity Magic 1 | Magic_Spells_Impact_Electricity25.wav | 1.3 s from its first sound |
| `wardzap.ogg` | A spell sent back by a ward: a crack of it | GDC 2020 | David Dumais Audio - Electricity Magic 1 | Magic_Spells_CastShort_Electricity_General08.wav | 1 s from its first sound |
| `zap.ogg` | Lightning let go: a surge of it | GDC 2018 | Gamemaster Audio - Magic and Spell Sounds | electric_surge_blast_04.wav | 0.95 s from 0.24 s in |
| `slash.ogg` | The Cleave let go: a short ringing swoosh, like a blade drawn through the air | GDC 2016 | 3maze -  Cinematic Swoosh | pang_short_R_to_L_003.wav | all of it |
| `glint.ogg` | The Cleave being drawn: a soft glowing swoosh | GDC 2016 | 3maze -  Cinematic Swoosh | glow_med_L_to_R_002.wav | all of it |
| `cuthit.ogg` | The Cleave cutting: a deep, heavy cinematic hit | GDC 2016 | SoundBits -  Cinematic Hits & Transitions 2 | CHT2_Cinematic_Hit_096.wav | 4 s from its first sound |
| `shing.ogg` | The Cleave cutting: a blade drawn hard across metal, high and piercing | GDC 2020 | 344 Audio - Medieval Battle | Sword Scrapes Multiple, Battle, Metal, Slash, Draw.wav | 0.42 s from 0.15 s in |
| `bladering.ogg` | The Cleave cutting: the blade ringing on after it, one high clear note | GDC 2019 | L.A. Sounds - Transition Movement Pack 002 | Sword Ring Scrape Gleam 02.wav | 1.1 s from 1.5 s in |
| `clang.ogg` | The Cleave cutting: steel struck once, short and bright | GDC 2020 | SmartSoundFX - Medieval | SWORD Hit Metal 02.wav | 0.5 s from its first sound |
| `crack.ogg` | Lightning: the snap of a high-voltage arc | GDC 2018 | Hear and Now Sound - High Voltage Electricity - The Essential Collection | High Voltage Electric Arcs 2.wav | 0.24 s from 5.79 s in |
| `shock.ogg` | Lightning crawling over whoever it struck: a buzzing shock | GDC 2018 | Hear and Now Sound - High Voltage Electricity - The Essential Collection | Damp Electric Shock 8.wav | 0.6 s from 8.4 s in |
| `thunder.ogg` | Lightning: the crack of thunder under it | GDC 2018 | Soundrangers - Thunder | thunder_strike_03.wav | 0.9 s from 0.58 s in |
| `rockup.ogg` | A wall of stone thrown up out of the ground: a great blow of rock | GDC 2020 | PMSFX - Rocky Impacts | PM_RI_Designed_19 Rocks Impact Hit Big LFE Heavy Designed.wav | 1.2 s from its first sound |
| `rockbreak.ogg` | A wall of stone knocked down: rock struck hard, three times over | GDC 2020 | PMSFX - Rocky Impacts | PM_RI_Designed_7 Rocks Impact Hit Big LFE Heavy Designed.wav | 1.4 s from its first sound |
| `rockhit.ogg` | A spell striking a wall of stone: one stone struck | GDC 2020 | PMSFX - Rocky Impacts | PM_RI_Source_53 Rocks Impact Hit Single Stone.wav | 0.6 s from its first sound |
| `page.ogg` | A menu (paper): a sheet of paper slid over another | GDC 2020 | SpillAudio - Paper | a4_sheet_page_sliding_001.wav | 0.4 s from 0.45 s in |
| `leaf.ogg` | A menu (paper), a game gone into: a newspaper opened | GDC 2020 | SpillAudio - Paper | newspaper_opening_009.wav | 0.55 s from 0.15 s in |
| `click.ogg` | A menu (soft clicks): one very small click | GDC 2018 | Glitchedtones - User Interface | User Interface Click Button 25.wav | 0.08 s from its first sound |
| `bubbles.ogg` | A menu (soft clicks), a game gone into: a few bubbles | GDC 2018 | Glitchedtones - User Interface | User Interface Notification Bubbles 04.wav | 0.72 s from its first sound |
| `balafon.ogg` | A menu (balafon): two notes on a balafon, the second an octave up | GDC 2020 | Scoba Sounds - Scoba Ui Essentials | BALAFON - NOTIF OCT UP.wav | 0.8 s from 0.22 s in |
| `knock.ogg` | A spell stopped by a ward: a dull knock of metal | GDC 2015 | Timothy McHugh - Gorification [HD] | gore - large metal knife muted ring - 34.wav | all of it |
