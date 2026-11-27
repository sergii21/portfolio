# Polygon Reels

A slot game built with PixiJS, Vue 3 and TypeScript: wilds, free spins, big-win celebrations,
autoplay, turbo and sound. Portfolio project by Serhii Nahornyi.

**Play it: https://sergii21.github.io/portfolio/**

![A mega win in Polygon Reels](docs/screenshot.png)

![The free spins feature](docs/screenshot-free-spins.png)

Play credits only. There is no real money, no deposits and no prizes.

## Stack

- **PixiJS 8** for the game scene (WebGL)
- **Vue 3** (`<script setup>`) for the interface around it
- **TypeScript** in strict mode throughout
- **GSAP** for reel motion, win presentations and overlays
- **Web Audio API** for sound, synthesised at run time
- **Vite** for development and builds, **Vitest** for unit tests
- **GitHub Actions** for CI and deployment to GitHub Pages

The game ships no image or audio files: every symbol is drawn in code and baked into a texture,
and every sound is an oscillator with an envelope.

## Run it

Requires Node 22 or newer.

```bash
npm install
npm run dev      # development server
npm test         # unit tests
npm run build    # type-check and production build into dist/
```

Add `?seed=7` to the URL for a reproducible sequence of spins.

## The game

- 5 reels, 3 rows, 5 paylines (three straight, two V-shaped). A line pays for 3, 4 or 5 identical
  symbols in a row from the first reel.
- **Wild** appears on reels 2 to 4 and stands in for any paying symbol.
- **Scatter** pays anywhere: 3, 4 or 5 in view award 8, 12 or 20 **free spins**, which cost
  nothing and can be won again during the feature. After two scatters the remaining reels spin
  longer and glow in anticipation of a third.
- Wins of 10 total bets or more get a **big win** celebration, and 30 or more a **mega win**,
  with the amount counting up over a shower of coins.
- **Autoplay** (10, 25 or 50 spins), **turbo** spins and a **sound** toggle; turbo and sound are
  remembered between visits.
- Space spins. Pressing it again, or Stop, fast-forwards the reels and ends autoplay.
- **Reviewer shortcuts** under the game fix the next result to show free spins or a mega win on
  demand. They are a demo and QA aid; normal spins are always random.

### Return to player

**96.55%**, computed exactly from the reel strips and the paytable (`theoreticalRtp` in
`src/game/math.ts`): 86.32% from line wins, and the rest from free spins, of which a spin awards
0.106 on average. Because a free spin costs nothing, pays like any spin and can retrigger, the
total is `lines / (1 − freeSpinsPerSpin)`. The tests check both parts against a full enumeration of
all 11.9 million stop combinations.

## How it is built

```
src/
  game/                  framework-free game code
    config.ts            symbols, reel strips, paylines, paytable, features, layout: all data
    math.ts              spin outcome, wilds, scatters, win tiers, exact RTP
    rng.ts               Rng interface, crypto-based and seeded implementations
    StateMachine.ts      generic finite state machine
    Emitter.ts           typed publish/subscribe
    Game.ts              controller: balance, bet, free spins, autoplay, turbo, phase
    demo.ts              fixed results for the reviewer shortcuts
    shapes.ts            symbol outlines
    view/
      PixiSlotView.ts    the scene: implements the presenter interface the controller drives
      ReelView.ts        one reel: four recycled sprites driven by a GSAP timeline
      symbolArt.ts       faceted gem artwork, drawn in code and baked into textures
      Backdrop.ts        cabinet, drifting lights, title, payline markers, message bar
      Overlay.ts         big-win and free-spins announcements
      Particles.ts       pooled particle system for coins and sparkles
      AudioCues.ts       sound cues synthesised with the Web Audio API
  composables/useGame.ts bridges the game to Vue as a reactive snapshot
  components/            console, paytable dialog, reviewer shortcuts
tests/                   Vitest suites for the maths, the controller and the state machine
```

A few decisions worth pointing out:

- **The outcome comes first.** A round draws its stops and evaluates the wins before anything
  moves. The animation only reveals a result that already exists, which is how real slot games
  work and what makes the maths testable on its own.
- **The controller does not know PixiJS.** `Game` depends on the small `SlotPresenter` interface.
  `PixiSlotView` implements it for the browser; the tests pass a fake and exercise free spins,
  retriggers, autoplay and turbo in plain Node.
- **Randomness is injected.** The game takes an `Rng`. Production uses `crypto.getRandomValues`
  with rejection sampling; tests and `?seed=` use a seeded generator.
- **Reels do not scroll a long strip.** Each reel keeps four sprites and one number, `position`.
  Sprites are laid out from that number, and a sprite takes a new texture when it wraps from the
  bottom to the top. The sprites that wrap last receive the target symbols, so the reel lands on
  the result without any correction at the end.
- **Speed stays continuous.** The spin is three GSAP tweens (accelerate, cruise, settle with a
  small overshoot) whose durations are derived from the eases so the reel speed matches where
  they meet. The landing sound fires at the exact moment the reel first reaches its final
  position, which for that ease is halfway through the last tween.
- **Gems are shaded, not painted.** Each symbol is an outline plus a smaller "table"; the facets
  between them are filled according to how much they face a light direction. One function draws
  every cut, and the paytable shows the same textures exported from the renderer.
- **Particles are pooled.** Coins and sparkles reuse sprites instead of allocating per burst.
- **Vue stays out of the render loop.** The interface receives an immutable snapshot on each
  change and sends back commands.

## More

Experience and contact: https://sergii21.github.io/portfolio/experience.html
