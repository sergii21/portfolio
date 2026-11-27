<script setup lang="ts">
import gsap from 'gsap';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { AUTOPLAY_OPTIONS } from '../game/config';
import type { GameSnapshot } from '../game/Game';

const props = defineProps<{ snapshot: GameSnapshot; ready: boolean; muted: boolean }>();
const emit = defineEmits<{
  spin: [];
  bet: [step: -1 | 1];
  reset: [];
  autoplay: [rounds: number];
  turbo: [on: boolean];
  mute: [muted: boolean];
  paytable: [];
}>();

const credits = new Intl.NumberFormat('en-US');

/** The win counts up from zero instead of jumping to its value. */
const counter = { value: 0 };
const shownWin = ref(0);

watch(
  () => props.snapshot.lastWin,
  (win) => {
    gsap.killTweensOf(counter);
    if (win === 0) {
      counter.value = 0;
      shownWin.value = 0;
      return;
    }
    gsap.to(counter, {
      value: win,
      duration: 0.7,
      ease: 'power1.out',
      onUpdate: () => (shownWin.value = Math.round(counter.value)),
    });
  },
);

onBeforeUnmount(() => gsap.killTweensOf(counter));

const autoMenuOpen = ref(false);
const busy = computed(() => props.snapshot.phase !== 'idle');
const outOfCredits = computed(() => props.ready && !busy.value && props.snapshot.balance < props.snapshot.totalBet);
const spinDisabled = computed(() => !props.ready || (!busy.value && !props.snapshot.canSpin));
const spinLabel = computed(() => {
  if (!busy.value) return 'Spin';
  return props.snapshot.autoplayRemaining > 0 ? `Stop · ${props.snapshot.autoplayRemaining}` : 'Stop';
});

watch(busy, (isBusy) => {
  if (isBusy) autoMenuOpen.value = false;
});

function pickAutoplay(rounds: number): void {
  autoMenuOpen.value = false;
  emit('autoplay', rounds);
}
</script>

<template>
  <div class="console">
    <div class="tools">
      <button type="button" class="tool" aria-label="Paytable and rules" title="Paytable and rules" @click="emit('paytable')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></svg>
      </button>
      <button
        type="button"
        class="tool"
        :aria-pressed="!muted"
        :aria-label="muted ? 'Turn sound on' : 'Turn sound off'"
        :title="muted ? 'Sound is off' : 'Sound is on'"
        @click="emit('mute', !muted)"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" />
          <path v-if="muted" d="M16 9.5l5 5M21 9.5l-5 5" />
          <path v-else d="M15.5 9a4.5 4.5 0 010 6M18 6.5a8 8 0 010 11" />
        </svg>
      </button>
      <button
        type="button"
        class="tool"
        :aria-pressed="snapshot.turbo"
        aria-label="Turbo spins"
        :title="snapshot.turbo ? 'Turbo is on' : 'Turbo is off'"
        @click="emit('turbo', !snapshot.turbo)"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 3L5 13.5h6L10 21l8.5-11H12.5z" /></svg>
      </button>
    </div>

    <dl class="stats">
      <div class="stat">
        <dt>Balance</dt>
        <dd data-testid="balance">{{ credits.format(snapshot.balance) }}</dd>
      </div>
      <div class="stat">
        <dt>Bet</dt>
        <dd class="bet">
          <button type="button" class="step" :disabled="!snapshot.canLowerBet" aria-label="Lower bet" @click="emit('bet', -1)">−</button>
          <span data-testid="bet">{{ credits.format(snapshot.totalBet) }}</span>
          <button type="button" class="step" :disabled="!snapshot.canRaiseBet" aria-label="Raise bet" @click="emit('bet', 1)">+</button>
        </dd>
      </div>
      <div class="stat" :class="{ 'stat--win': shownWin > 0 }">
        <dt>Win</dt>
        <dd data-testid="win" aria-live="polite">{{ credits.format(shownWin) }}</dd>
      </div>
    </dl>

    <div class="actions">
      <div class="auto">
        <button
          type="button"
          class="tool tool--wide"
          :disabled="!snapshot.canSpin"
          aria-haspopup="true"
          :aria-expanded="autoMenuOpen"
          data-testid="auto"
          @click="autoMenuOpen = !autoMenuOpen"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 11a7 7 0 0112.5-4.2M19 13a7 7 0 01-12.5 4.2" />
            <path d="M18 3v4h-4M6 21v-4h4" />
          </svg>
          Auto
        </button>
        <div v-if="autoMenuOpen" class="auto-menu" role="menu" aria-label="Number of automatic spins">
          <button
            v-for="rounds in AUTOPLAY_OPTIONS"
            :key="rounds"
            type="button"
            role="menuitem"
            :data-testid="`auto-${rounds}`"
            @click="pickAutoplay(rounds)"
          >
            {{ rounds }} spins
          </button>
        </div>
      </div>

      <button v-if="outOfCredits" type="button" class="spin spin--reset" @click="emit('reset')">Reset credits</button>
      <button v-else type="button" class="spin" data-testid="spin" :disabled="spinDisabled" @click="emit('spin')">
        {{ spinLabel }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.console {
  display: flex;
  align-items: stretch;
  gap: 0.6rem;
  margin-top: 0.6rem;
  padding: 0.6rem;
  background: linear-gradient(180deg, #1b1647, #0e0d2b);
  border: 1px solid var(--border-strong);
  border-radius: 1.1rem;
}

.tools,
.actions {
  display: flex;
  align-items: stretch;
  gap: 0.4rem;
}

.tool {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  min-width: 2.75rem;
  padding: 0 0.6rem;
  border-radius: 0.75rem;
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--muted);
  font-size: 0.85rem;
  font-weight: 700;
  cursor: pointer;
}

.tool svg {
  width: 1.25rem;
  height: 1.25rem;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.tool:hover:not(:disabled) {
  color: var(--text);
  border-color: var(--accent);
}

.tool[aria-pressed='true'] {
  color: var(--accent);
  border-color: var(--accent);
  background: rgba(250, 204, 21, 0.1);
}

.tool:disabled {
  opacity: 0.4;
  cursor: default;
}

.stats {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.4rem;
  margin: 0;
}

.stat {
  background: #070919;
  border: 1px solid var(--border);
  border-radius: 0.75rem;
  padding: 0.35rem 0.75rem 0.45rem;
  min-width: 0;
}

.stat dt {
  font-size: 0.68rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--muted);
}

.stat dd {
  margin: 0;
  font-size: 1.3rem;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  line-height: 1.3;
}

.stat--win dd {
  color: var(--accent);
}

.bet {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.3rem;
}

.step {
  width: 1.7rem;
  height: 1.7rem;
  flex: none;
  border-radius: 50%;
  border: 1px solid var(--border-strong);
  background: transparent;
  color: var(--text);
  font-size: 1.1rem;
  line-height: 1;
  cursor: pointer;
}

.step:hover:not(:disabled) {
  border-color: var(--accent);
  color: var(--accent);
}

.step:disabled {
  opacity: 0.35;
  cursor: default;
}

.auto {
  position: relative;
  display: flex;
}

.auto-menu {
  position: absolute;
  bottom: calc(100% + 0.4rem);
  right: 0;
  z-index: 2;
  display: grid;
  gap: 0.25rem;
  padding: 0.35rem;
  min-width: 7.5rem;
  background: #14113a;
  border: 1px solid var(--border-strong);
  border-radius: 0.75rem;
  box-shadow: 0 0.75rem 2rem rgba(0, 0, 0, 0.5);
}

.auto-menu button {
  padding: 0.45rem 0.75rem;
  border: 0;
  border-radius: 0.5rem;
  background: transparent;
  color: var(--text);
  font-size: 0.9rem;
  font-weight: 700;
  text-align: left;
  cursor: pointer;
}

.auto-menu button:hover {
  background: rgba(250, 204, 21, 0.14);
  color: var(--accent);
}

.spin {
  min-width: 8.5rem;
  border: 0;
  border-radius: 0.85rem;
  padding: 0 1.25rem;
  background: linear-gradient(180deg, #fde047, #f59e0b);
  box-shadow:
    inset 0 2px 0 rgba(255, 255, 255, 0.55),
    0 3px 0 #92590a;
  color: #1a1304;
  font-size: 1.2rem;
  font-weight: 900;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  white-space: nowrap;
  cursor: pointer;
  transition:
    transform 0.08s ease,
    box-shadow 0.08s ease,
    filter 0.15s ease;
}

.spin:hover:not(:disabled) {
  filter: brightness(1.08);
}

.spin:active:not(:disabled) {
  transform: translateY(2px);
  box-shadow:
    inset 0 2px 0 rgba(255, 255, 255, 0.55),
    0 1px 0 #92590a;
}

.spin:disabled {
  filter: grayscale(0.7) brightness(0.7);
  cursor: default;
}

.spin--reset {
  background: linear-gradient(180deg, #5eead4, #14b8a6);
  box-shadow:
    inset 0 2px 0 rgba(255, 255, 255, 0.55),
    0 3px 0 #0b6b61;
  font-size: 0.95rem;
}

@media (max-width: 46rem) {
  .console {
    flex-wrap: wrap;
  }

  .stats {
    order: -1;
    flex-basis: 100%;
  }

  .tool {
    min-height: 2.9rem;
  }

  /* Let Auto and Spin take part in the console's own wrapping. */
  .actions {
    display: contents;
  }

  .auto {
    flex: 1;
  }

  .tool--wide {
    width: 100%;
  }

  .spin {
    flex-basis: 100%;
    min-height: 3.3rem;
  }

  .stat dd {
    font-size: 1.1rem;
  }
}
</style>
