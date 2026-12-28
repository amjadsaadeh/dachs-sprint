# Dachsprint

An endless runner for the browser. A badger (*Dachs*) sprints across the roofs (*Dach*) of an
old town; the town scrolls by itself and gets faster the further you get.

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

- Distance earns points, a pear earns 50.
- You have three lives; a stack of boxes costs one.
- **Kite**: fly above everything for about 3 seconds, along a trail of pears.
- **Umbrella**: for 6 seconds you smash boxes instead of getting hurt.
- The five best scores are kept in the browser you play in.

## Code

- `src/sim.js`: the rules. No drawing, fully repeatable from a seed. Balance values are in `TUNE`.
- `src/art.js`: all drawing. `src/input.js`: the three controls. `src/audio.js`: sound and music.
- `src/main.js`: screens, loop and effects.

`npm test` checks the rules. One test plays generated levels with a look-ahead player to
make sure no spot is impossible to survive.
