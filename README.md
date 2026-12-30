# Dachsprint

An endless runner for the browser. A badger (*Dachs*) sprints across the roofs (*Dach*) of an
old town; the town scrolls by itself and gets faster the further you get. A second player can
join on the same screen as a dolphin. Everything is pixel art, drawn in code.

![Title screen with the badger running past the town at sunset](docs/menu.png)

## Screenshots

| | |
|---|---|
| ![The badger upside down in mid-air above an awning](docs/salto.png) <br> A salto up to the high awnings | ![The badger hanging from a kite, following a trail of pears](docs/kite.png) <br> Kite: fly above everything |
| ![The badger in a glowing bubble breaking through boxes at night](docs/umbrella.png) <br> Umbrella: smash through boxes | ![The game on a phone held sideways, with on-screen buttons](docs/phone.png) <br> Touch controls on a phone |
| ![Badger and dolphin on the same roof, the dolphin in the middle of a salto](docs/coop.png) <br> Couch co-op: badger and dolphin | |

## Play

```
npm start        # then open http://localhost:8080
```

There is no build step and nothing to install: any static web server can host the folder.
Opening `index.html` directly from disk does not work, because browsers block modules there.

| | Keyboard | Controller | Touch |
|---|---|---|---|
| Move | ← → or A D | Left stick or d-pad | ◀ ▶ |
| Small jump | Space or J | A or X | Jump |
| Big salto jump | ↑, W or K | B or Y | Salto |
| Dive / drop through an awning | ↓ or S | Stick or d-pad down | ▼ |
| Pause | P or Esc | Start | Pause button |
| Sound | M | | Menu |

The **Show fps** switch on the title and pause screens displays the frames per second and the longest
gap between two frames, updated twice a second. At 60 fps a gap is about 17 ms; a high one is a visible stutter.

### Two players

Click **2 players** on the title screen, or press 2 on the keyboard or Y on a controller.

| | Move | Small jump | Big salto jump | Dive / drop | Controller |
|---|---|---|---|---|---|
| Badger | A D | Space | W | S | the first to press a button |
| Dolphin | ← → | Enter or numpad 0 | ↑ | ↓ | the second to press a button |

- The keys keep working next to the controllers, so one controller and one keyboard are enough.
- Each player has three lives and their own kite and umbrella. Pears and score are shared.
- When one player is out, the other keeps running; the run ends when both are out.
- **Lifebuoy**: appears on an awning a few seconds after a player goes out, and again if you miss
  it. Grab it to bring your partner back with one life.
- The kite only speeds up the town when nobody is left on the roofs.
- Many keyboards miss some combinations of three or more keys. If jumps get lost, use a controller.

### Rules

- Distance earns points, a pear earns 50.
- You have three lives; a stack of boxes costs one.
- **Kite**: fly above everything for about 3 seconds, along a trail of pears.
- **Umbrella**: for 6 seconds you smash boxes instead of getting hurt.
- The five best scores are kept in the browser you play in, separately for one and two players.

## Code

- `src/sim.js`: the rules. No drawing, fully repeatable from a seed. Balance values are in `TUNE`.
- `src/art.js`: all drawing. Shapes are baked into hard-edged sprites at one pixel per 3 game units (`PX`);
  the page enlarges each to a whole number of screen pixels, so how far ahead you see varies a little with the window size.
- `src/frames.js`: the runners' bodies, legs and arms as hand-drawn pixels, eight frames per stride. Edit the letters to change them.
- `src/input.js`: keyboard, controllers and touch. `src/audio.js`: sound effects and the 8-bit theme. The melody is written as note names in `THEME`.
- `fonts/`: Press Start 2P and Jersey 10, both under the SIL Open Font License (texts alongside). The game loads nothing from other sites.
- `src/fps.js`: the frame timing behind the fps display.
- `src/check.js`: the speed check below.
- `src/main.js`: screens, loop and effects.

`npm test` checks the rules. One test plays generated levels with a look-ahead player to
make sure no spot is impossible to survive.

`test/fps.test.js` plays in a real Chrome with a phone's screen and a slowed-down processor. It prints
the fps and frame times, and fails if a frame needs too many draw calls or late-made sprites. It needs Chrome or Chromium
(`CHROME_PATH` if it is not found) and is skipped without one, except on the build server. Its fps are for
comparing two versions on the same computer; for the real figure, use the switch on the phone itself.

To find out what is slow on a device, open the game with `?check` at the end of the address. It plays by
itself for about half a minute, switches off one thing at a time and shows the frame times in a table.

## Deploy

Every push to `main` runs the tests and then publishes the game to GitHub Pages
(`.github/workflows/pages.yml`). Only `index.html`, `style.css`, `src/` and `fonts/` go online;
add any new top-level file or folder the game needs to the "Collect the site" step.
Pull requests run the tests only.

One-time setup: in the repository settings under **Pages**, set **Source** to **GitHub Actions**.
A private repository needs a paid GitHub plan for this.
