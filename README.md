# Polygon Reels

A slot-style browser game demo: a PixiJS scene, a Vue 3 interface and TypeScript game logic.
Portfolio project by Serhii Nahornyi.

**Play it: https://sergii21.github.io/portfolio/**

![Polygon Reels after a winning spin](docs/screenshot.png)

Play credits only. There is no real money, no deposits and no prizes.

## Stack

- **PixiJS 8** for the game scene (WebGL)
- **Vue 3** (`<script setup>`) for the interface around it
- **TypeScript** in strict mode throughout
- **GSAP** for reel motion, win highlights and the win counter
- **Vite** for development and builds, **Vitest** for unit tests
- **GitHub Actions** for CI and deployment to GitHub Pages

## Run it

Requires Node 22 or newer.

```bash
npm install
npm run dev      # development server
npm test         # unit tests
npm run build    # type-check and production build into dist/
```

Add `?seed=7` to the URL for a reproducible sequence of spins (seed 7 opens with a win).

## The game

- 5 reels, 3 rows, 5 paylines (three straight, two V-shaped).
- A line pays for 3, 4 or 5 identical symbols in a row, starting from the first reel.
- The total bet is the line bet times 5; payouts are multiples of the line bet.
- Return to player is **95.76%**, computed exactly from the reel strips and the paytable
  (`theoreticalRtp` in `src/game/math.ts`) and checked in the tests against a full enumeration of
  all 3.2 million stop combinations.
- Space spins; pressing it again, or clicking Stop, fast-forwards the reels.

## How it is built

```
src/
  game/                  framework-free game code
    config.ts            symbols, reel strips, paylines, paytable, layout: all data
    math.ts              spin outcome, payline evaluation, exact RTP
    rng.ts               Rng interface, crypto-based and seeded implementations
    StateMachine.ts      generic finite state machine
    Emitter.ts           typed publish/subscribe
    Game.ts              controller: balance, bet, phase; drives a SlotPresenter
    shapes.ts            symbol geometry shared by PixiJS and SVG
    view/
      PixiSlotView.ts    the PixiJS scene: background, reels, win lines, resizing
      ReelView.ts        one reel: four recycled sprites driven by a GSAP timeline
      symbolTextures.ts  draws each symbol once and bakes it into a texture
  composables/useGame.ts bridges the game to Vue as a reactive snapshot
  components/            HUD, paytable, SVG symbol icon
tests/                   Vitest suites for the maths, the controller and the state machine
```

A few decisions worth pointing out:

- **The outcome comes first.** `spin()` draws the stops and evaluates the wins before anything
  moves. The animation only reveals a result that already exists, which is how real slot games
  work and what makes the maths testable on its own.
- **The controller does not know PixiJS.** `Game` depends on the small `SlotPresenter` interface.
  `PixiSlotView` implements it for the browser; the tests pass a fake and run in plain Node.
- **Randomness is injected.** The game takes an `Rng`. Production uses `crypto.getRandomValues`
  with rejection sampling; tests and `?seed=` use a seeded generator.
- **Reels do not scroll a long strip.** Each reel keeps four sprites and one number, `position`.
  Sprites are laid out from that number, and a sprite takes a new texture when it wraps from the
  bottom to the top. The sprites that wrap last receive the target symbols, so the reel lands on
  the result without any correction at the end.
- **Speed stays continuous.** The spin is three GSAP tweens (accelerate, cruise, settle with a
  small overshoot) whose durations are derived from the eases so the reel speed matches where
  they meet.
- **No image assets.** Symbols are drawn with `Graphics` and rendered to textures at start-up. The
  paytable draws the same geometry as SVG, so the two cannot drift apart.
- **Vue stays out of the render loop.** The interface receives an immutable snapshot on each
  change and sends back three commands: spin, change bet, reset.

## More

Experience and contact: https://sergii21.github.io/portfolio/experience.html
