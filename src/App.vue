<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import GameConsole from './components/GameConsole.vue';
import PaytableDialog from './components/PaytableDialog.vue';
import ReviewerShortcuts from './components/ReviewerShortcuts.vue';
import { useGame } from './composables/useGame';
import { PAYLINES, REEL_COUNT, ROW_COUNT, STAGE_HEIGHT, STAGE_WIDTH } from './game/config';
import { theoreticalRtp } from './game/math';

const stage = ref<HTMLElement | null>(null);
const {
  snapshot,
  symbolImages,
  ready,
  error,
  muted,
  spin,
  changeBet,
  reset,
  startAutoplay,
  setTurbo,
  setMuted,
  demoFreeSpins,
  demoBigWin,
} = useGame(stage);

const paytableOpen = ref(false);
const credits = new Intl.NumberFormat('en-US');
const rtp = (theoreticalRtp().total * 100).toFixed(2);
const experienceUrl = `${import.meta.env.BASE_URL}experience.html`;
const sourceUrl = 'https://github.com/sergii21/portfolio';

/** Space spins from anywhere on the page, unless a control that uses the key itself has focus. */
function onKeydown(event: KeyboardEvent): void {
  if (event.code !== 'Space' || event.repeat || paytableOpen.value) return;
  const target = event.target instanceof HTMLElement ? event.target : null;
  if (target?.closest('button, a, input, textarea, select')) return;
  event.preventDefault();
  spin();
}

onMounted(() => window.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown));
</script>

<template>
  <div class="page">
    <header class="masthead">
      <div>
        <h1>Polygon Reels</h1>
        <p class="tagline">A slot game built with PixiJS, Vue 3 and TypeScript. Play credits only.</p>
      </div>
      <nav class="links" aria-label="Portfolio">
        <a :href="sourceUrl">Source code</a>
        <a :href="experienceUrl">Experience</a>
      </nav>
    </header>

    <main>
      <section class="game" aria-label="Game">
        <div class="stage-wrap">
          <div
            ref="stage"
            class="stage"
            :style="{ aspectRatio: `${STAGE_WIDTH} / ${STAGE_HEIGHT}` }"
            role="img"
            :aria-label="`Slot machine with ${REEL_COUNT} reels and ${ROW_COUNT} rows`"
          >
            <p v-if="error" class="stage-message" role="alert">{{ error }}</p>
            <p v-else-if="!ready" class="stage-message">Loading…</p>
          </div>
          <p v-if="snapshot.freeSpins" class="free-spins" data-testid="free-spins" aria-live="polite">
            Free spin {{ Math.max(1, snapshot.freeSpins.played) }} of {{ snapshot.freeSpins.total }}
            <span>Won {{ credits.format(snapshot.freeSpins.won) }}</span>
          </p>
        </div>

        <GameConsole
          :snapshot="snapshot"
          :ready="ready"
          :muted="muted"
          @spin="spin"
          @bet="changeBet"
          @reset="reset"
          @autoplay="startAutoplay"
          @turbo="setTurbo"
          @mute="setMuted"
          @paytable="paytableOpen = true"
        />
        <p class="hint">Space spins. Pressing it again, or Stop, fast-forwards the reels and ends autoplay.</p>
      </section>

      <ReviewerShortcuts :enabled="snapshot.canSpin" @free-spins="demoFreeSpins" @big-win="demoBigWin" />

      <section aria-labelledby="built-title">
        <h2 id="built-title">How it is built</h2>
        <ul class="built">
          <li>
            <strong>Game logic</strong> is framework-free TypeScript. Reel strips, {{ PAYLINES.length }} paylines, the
            paytable, wilds and the free spins feature are plain data and pure functions, and the result of a spin is
            decided before the reels move. The return to player, computed exactly from the strips, is {{ rtp }}%.
          </li>
          <li>
            <strong>Rendering</strong> is a PixiJS 8 scene on WebGL. Every symbol is a faceted gem drawn in code and
            baked into a texture, so the game ships no image files. Each reel recycles four sprites; GSAP timelines
            drive the spin, the anticipation before a third scatter, the win lines and the big-win celebration.
          </li>
          <li>
            <strong>Sound</strong> is synthesised with the Web Audio API, so there are no audio files either.
          </li>
          <li>
            <strong>Interface</strong> is Vue 3. Components read an immutable snapshot of the game state; the game
            controller talks to the renderer through an interface, so free spins, autoplay and turbo are unit-tested
            without a browser.
          </li>
          <li>
            <strong>Tooling</strong> is Vite and Vitest, with a GitHub Actions workflow that tests, type-checks, builds
            and deploys to GitHub Pages.
          </li>
        </ul>
      </section>
    </main>

    <footer class="footer">
      <p>Play credits only. There is no real money, no deposits and no prizes.</p>
      <p>
        Built by Serhii Nahornyi · <a :href="sourceUrl">github.com/sergii21/portfolio</a> ·
        <a :href="experienceUrl">Experience and contact</a>
      </p>
    </footer>

    <PaytableDialog :open="paytableOpen" :images="symbolImages" @close="paytableOpen = false" />
  </div>
</template>

<style scoped>
.page {
  max-width: 54rem;
  margin: 0 auto;
  padding: 1.75rem 1.25rem 3rem;
}

.masthead {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 0.75rem 2rem;
  flex-wrap: wrap;
  margin-bottom: 1.1rem;
}

h1 {
  margin: 0;
  font-size: 1.9rem;
  line-height: 1.15;
  letter-spacing: -0.01em;
}

.tagline {
  margin: 0.25rem 0 0;
  color: var(--muted);
}

.links {
  display: flex;
  gap: 1.25rem;
  white-space: nowrap;
}

.stage-wrap {
  position: relative;
}

.stage {
  position: relative;
  width: 100%;
  border-radius: 1.4rem;
  overflow: hidden;
  box-shadow: 0 1.5rem 4rem rgba(40, 20, 120, 0.45);
}

.stage :deep(canvas) {
  display: block;
}

.stage-message {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  margin: 0;
  padding: 1rem;
  text-align: center;
  color: var(--muted);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: inherit;
}

.free-spins {
  position: absolute;
  top: 0.6rem;
  right: 0.75rem;
  margin: 0;
  padding: 0.3rem 0.75rem;
  border-radius: 999px;
  background: rgba(5, 7, 26, 0.82);
  border: 1px solid var(--accent);
  color: var(--accent);
  font-size: 0.85rem;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}

.free-spins span {
  margin-left: 0.6rem;
  color: var(--text);
}

.hint {
  margin: 0.6rem 0 0;
  font-size: 0.85rem;
  color: var(--muted);
}

main > section + section {
  margin-top: 2rem;
}

.built {
  margin: 0;
  padding-left: 1.15rem;
  display: grid;
  gap: 0.6rem;
}

.footer {
  margin-top: 3rem;
  padding-top: 1.25rem;
  border-top: 1px solid var(--border);
  color: var(--muted);
  font-size: 0.9rem;
}

.footer p {
  margin: 0.25rem 0;
}

@media (max-width: 36rem) {
  .page {
    padding: 1.25rem 0.75rem 2.5rem;
  }

  .stage {
    border-radius: 0.9rem;
  }

  /* The scaled-down title fills the top of the canvas, so the badge moves below it. */
  .free-spins {
    position: static;
    margin-top: 0.5rem;
    text-align: center;
  }
}
</style>
