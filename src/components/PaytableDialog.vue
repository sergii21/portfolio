<script setup lang="ts">
import { ref, watch } from 'vue';
import {
  cssColor,
  FREE_SPINS_AWARDS,
  MIN_MATCH,
  PAYING_SYMBOLS,
  PAYLINE_COLORS,
  PAYLINES,
  REEL_COUNT,
  ROW_COUNT,
  SCATTER,
  WILD,
  type SymbolId,
} from '../game/config';
import { theoreticalRtp } from '../game/math';

const props = defineProps<{ open: boolean; images: Readonly<Record<SymbolId, string>> | null }>();
const emit = defineEmits<{ close: [] }>();

const dialog = ref<HTMLDialogElement | null>(null);

watch(
  () => props.open,
  (open) => {
    if (open) dialog.value?.showModal();
    else dialog.value?.close();
  },
);

/** Highest-paying symbol first, the way paytables are usually read. */
const symbols = [...PAYING_SYMBOLS].reverse();
const rows = Array.from({ length: ROW_COUNT }, (_, row) => row);
const reels = Array.from({ length: REEL_COUNT }, (_, reel) => reel);
const awards = Object.entries(FREE_SPINS_AWARDS);
const credits = new Intl.NumberFormat('en-US');
const rtp = theoreticalRtp();
const percent = (value: number): string => `${(value * 100).toFixed(2)}%`;

/** A click on the backdrop lands on the dialog element itself, not on its content. */
function onBackdropClick(event: MouseEvent): void {
  if (event.target === dialog.value) emit('close');
}
</script>

<template>
  <dialog ref="dialog" class="paytable" aria-labelledby="paytable-title" @close="emit('close')" @click="onBackdropClick">
    <div class="sheet">
      <header class="sheet-head">
        <h2 id="paytable-title">Paytable and rules</h2>
        <button type="button" class="close" aria-label="Close" @click="emit('close')">×</button>
      </header>

      <p class="note">
        Payouts are multiples of the line bet, which is the total bet divided by {{ PAYLINES.length }} lines. A line
        pays for {{ MIN_MATCH }} or more identical symbols in a row, starting from the first reel.
      </p>

      <ul class="symbols">
        <li v-for="symbol in symbols" :key="symbol.id" class="symbol">
          <img v-if="images" :src="images[symbol.id]" :alt="symbol.label" width="62" height="62" />
          <span class="pays">
            <span v-for="(pay, index) in symbol.pays" :key="index">
              <span class="count">{{ MIN_MATCH + index }}×</span> {{ credits.format(pay) }}
            </span>
          </span>
        </li>
      </ul>

      <ul class="features">
        <li class="feature">
          <img v-if="images" :src="images[WILD.id]" :alt="WILD.label" width="62" height="62" />
          <p><strong>Wild</strong> appears on reels 2, 3 and 4 and stands in for any paying symbol on a line.</p>
        </li>
        <li class="feature">
          <img v-if="images" :src="images[SCATTER.id]" :alt="SCATTER.label" width="62" height="62" />
          <p>
            <strong>Scatter</strong> pays anywhere in view:
            <span v-for="([count, spins], index) in awards" :key="count"
              >{{ index > 0 ? ', ' : ' ' }}{{ count }} award {{ spins }} free spins</span
            >. Free spins cost nothing, use the bet of the triggering spin and can be won again during the feature.
          </p>
        </li>
      </ul>

      <h3>Paylines</h3>
      <ul class="lines">
        <li v-for="(line, lineIndex) in PAYLINES" :key="lineIndex" class="line">
          <svg
            :viewBox="`0 0 ${REEL_COUNT * 10} ${ROW_COUNT * 10}`"
            role="img"
            :aria-label="`Payline ${lineIndex + 1}: rows ${line.map((row) => row + 1).join(', ')}`"
          >
            <template v-for="reel in reels" :key="reel">
              <rect
                v-for="row in rows"
                :key="row"
                :x="reel * 10 + 1"
                :y="row * 10 + 1"
                width="8"
                height="8"
                rx="2"
                :fill="line[reel] === row ? cssColor(PAYLINE_COLORS[lineIndex]!) : 'currentColor'"
                :fill-opacity="line[reel] === row ? 1 : 0.14"
              />
            </template>
          </svg>
          <span>Line {{ lineIndex + 1 }}</span>
        </li>
      </ul>

      <h3>Return to player</h3>
      <p class="note">
        {{ percent(rtp.total) }}, computed exactly from the reel strips: {{ percent(rtp.lines) }} from line wins, and
        the rest from free spins, of which a spin awards {{ rtp.freeSpinsPerSpin.toFixed(3) }} on average.
      </p>
    </div>
  </dialog>
</template>

<style scoped>
.paytable {
  width: min(44rem, calc(100vw - 1.5rem));
  max-height: calc(100vh - 1.5rem);
  padding: 0;
  border: 1px solid var(--border-strong);
  border-radius: 1.1rem;
  background: #100e30;
  color: var(--text);
}

.paytable::backdrop {
  background: rgba(3, 4, 15, 0.75);
}

.sheet {
  padding: 1.25rem 1.5rem 1.5rem;
}

.sheet-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 0.5rem;
}

.sheet-head h2 {
  margin: 0;
}

.close {
  width: 2.25rem;
  height: 2.25rem;
  border-radius: 50%;
  border: 1px solid var(--border-strong);
  background: transparent;
  color: var(--text);
  font-size: 1.4rem;
  line-height: 1;
  cursor: pointer;
}

.close:hover {
  border-color: var(--accent);
  color: var(--accent);
}

.note {
  color: var(--muted);
  margin: 0 0 1rem;
}

.symbols,
.features,
.lines {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 0.5rem;
}

.symbols {
  grid-template-columns: repeat(auto-fill, minmax(11.5rem, 1fr));
}

.symbol,
.feature {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 0.85rem;
  padding: 0.3rem 0.9rem 0.3rem 0.4rem;
}

.symbol img,
.feature img {
  flex: none;
}

.pays {
  display: grid;
  font-variant-numeric: tabular-nums;
  line-height: 1.35;
}

.count {
  display: inline-block;
  width: 1.6rem;
  color: var(--muted);
}

.features {
  margin-top: 0.5rem;
}

.feature p {
  margin: 0.3rem 0;
}

h3 {
  margin: 1.4rem 0 0.7rem;
}

.lines {
  grid-template-columns: repeat(auto-fill, minmax(6rem, 1fr));
}

.line {
  display: grid;
  gap: 0.35rem;
  justify-items: center;
  color: var(--muted);
  font-size: 0.85rem;
}

.line svg {
  width: 100%;
  max-width: 6.5rem;
  color: var(--text);
}
</style>
