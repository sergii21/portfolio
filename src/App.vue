<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import GameHud from './components/GameHud.vue';
import PaytablePanel from './components/PaytablePanel.vue';
import { useGame } from './composables/useGame';
import { PAYLINES, REEL_COUNT, ROW_COUNT, STAGE_HEIGHT, STAGE_WIDTH } from './game/config';
import { theoreticalRtp } from './game/math';

const stage = ref<HTMLElement | null>(null);
const { snapshot, ready, error, spin, changeBet, reset } = useGame(stage);

const rtp = (theoreticalRtp() * 100).toFixed(2);
const experienceUrl = `${import.meta.env.BASE_URL}experience.html`;
const sourceUrl = 'https://github.com/sergii21/portfolio';

/** Space spins from anywhere on the page, unless a control that uses the key itself has focus. */
function onKeydown(event: KeyboardEvent): void {
  if (event.code !== 'Space' || event.repeat) return;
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
        <p class="tagline">A slot-style browser game demo: PixiJS scene, Vue 3 interface, TypeScript game logic.</p>
      </div>
      <nav class="links" aria-label="Portfolio">
        <a :href="sourceUrl">Source code</a>
        <a :href="experienceUrl">Experience</a>
      </nav>
    </header>

    <main>
      <section class="game" aria-label="Game">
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
        <GameHud :snapshot="snapshot" :ready="ready" @spin="spin" @bet="changeBet" @reset="reset" />
        <p class="hint">Press Space to spin. Press it again, or click Stop, to stop the reels early.</p>
      </section>

      <PaytablePanel />

      <section aria-labelledby="built-title">
        <h2 id="built-title">How it is built</h2>
        <ul class="built">
          <li>
            <strong>Game logic</strong> is framework-free TypeScript. Reel strips, {{ PAYLINES.length }} paylines and
            the paytable are plain data, and the result of a spin is decided before the reels move. The return to
            player, computed exactly from the strips, is {{ rtp }}%.
          </li>
          <li>
            <strong>Rendering</strong> is a PixiJS 8 scene on WebGL. Symbols are drawn in code and baked into
            textures, so there are no image assets. Each reel recycles four sprites, and GSAP timelines drive the
            spin, the stop and the win highlights.
          </li>
          <li>
            <strong>Interface</strong> is Vue 3. Components read an immutable snapshot of the game state; the game
            controller talks to the renderer through an interface, so it is unit-tested without a browser.
          </li>
          <li>
            <strong>Tooling</strong> is Vite and Vitest, with a GitHub Actions workflow that type-checks, tests,
            builds and deploys to GitHub Pages.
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
  </div>
</template>

<style scoped>
.page {
  max-width: 46rem;
  margin: 0 auto;
  padding: 2rem 1.25rem 3rem;
}

.masthead {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 1rem 2rem;
  flex-wrap: wrap;
  margin-bottom: 1.25rem;
}

h1 {
  margin: 0;
  font-size: 2rem;
  line-height: 1.15;
  letter-spacing: -0.01em;
}

.tagline {
  margin: 0.3rem 0 0;
  color: var(--muted);
}

.links {
  display: flex;
  gap: 1.25rem;
  white-space: nowrap;
}

.stage {
  position: relative;
  width: 100%;
  border-radius: 1.1rem;
  overflow: hidden;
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

.hint {
  margin: 0.75rem 0 0;
  font-size: 0.85rem;
  color: var(--muted);
}

main > section + section {
  margin-top: 2.5rem;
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
</style>
