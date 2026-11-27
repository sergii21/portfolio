<script setup lang="ts">
import gsap from 'gsap';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import type { GameSnapshot } from '../game/Game';

const props = defineProps<{ snapshot: GameSnapshot; ready: boolean }>();
const emit = defineEmits<{ spin: []; bet: [step: -1 | 1]; reset: [] }>();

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

const spinning = computed(() => props.snapshot.phase === 'spinning');
const outOfCredits = computed(
  () => props.ready && props.snapshot.phase === 'idle' && props.snapshot.balance < props.snapshot.totalBet,
);
const spinDisabled = computed(() => !props.ready || (!spinning.value && !props.snapshot.canSpin));
</script>

<template>
  <div class="hud">
    <dl class="stats">
      <div class="stat">
        <dt>Balance</dt>
        <dd data-testid="balance">{{ credits.format(snapshot.balance) }}</dd>
      </div>
      <div class="stat">
        <dt>Bet</dt>
        <dd class="bet">
          <button type="button" class="step" :disabled="!snapshot.canLowerBet" aria-label="Lower bet" @click="emit('bet', -1)">
            −
          </button>
          <span data-testid="bet">{{ credits.format(snapshot.totalBet) }}</span>
          <button type="button" class="step" :disabled="!snapshot.canRaiseBet" aria-label="Raise bet" @click="emit('bet', 1)">
            +
          </button>
        </dd>
      </div>
      <div class="stat" :class="{ 'stat--win': shownWin > 0 }">
        <dt>Win</dt>
        <dd data-testid="win" aria-live="polite">{{ credits.format(shownWin) }}</dd>
      </div>
    </dl>

    <button v-if="outOfCredits" type="button" class="spin spin--reset" @click="emit('reset')">Reset credits</button>
    <button v-else type="button" class="spin" data-testid="spin" :disabled="spinDisabled" @click="emit('spin')">
      {{ spinning ? 'Stop' : 'Spin' }}
    </button>
  </div>
</template>

<style scoped>
.hud {
  display: flex;
  gap: 0.75rem;
  align-items: stretch;
  margin-top: 0.75rem;
}

.stats {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.75rem;
  margin: 0;
}

.stat {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 0.85rem;
  padding: 0.55rem 0.9rem 0.65rem;
  min-width: 0;
}

.stat dt {
  font-size: 0.72rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--muted);
}

.stat dd {
  margin: 0.1rem 0 0;
  font-size: 1.35rem;
  font-weight: 700;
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
  gap: 0.4rem;
}

.step {
  width: 1.75rem;
  height: 1.75rem;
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

.spin {
  flex: none;
  min-width: 8.5rem;
  border: 0;
  border-radius: 0.85rem;
  padding: 0 1.5rem;
  background: linear-gradient(180deg, #fde047, #f59e0b);
  color: #1a1304;
  font-size: 1.25rem;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  cursor: pointer;
  transition:
    transform 0.08s ease,
    filter 0.15s ease;
}

.spin:hover:not(:disabled) {
  filter: brightness(1.08);
}

.spin:active:not(:disabled) {
  transform: translateY(2px);
}

.spin:disabled {
  filter: grayscale(0.7) brightness(0.7);
  cursor: default;
}

.spin--reset {
  background: linear-gradient(180deg, #5eead4, #14b8a6);
  font-size: 1rem;
}

@media (max-width: 36rem) {
  .hud {
    flex-direction: column;
  }

  .stats {
    gap: 0.5rem;
  }

  .stat {
    padding: 0.45rem 0.6rem 0.55rem;
  }

  .stat dd {
    font-size: 1.1rem;
  }

  .spin {
    padding: 0.85rem 1.5rem;
  }
}
</style>
