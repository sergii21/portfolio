<script setup lang="ts">
import { cssColor, MIN_MATCH, PAYLINE_COLORS, PAYLINES, REEL_COUNT, ROW_COUNT, SYMBOLS } from '../game/config';
import SymbolIcon from './SymbolIcon.vue';

/** Highest-paying symbol first, the way paytables are usually read. */
const symbols = [...SYMBOLS].reverse();
const rows = Array.from({ length: ROW_COUNT }, (_, row) => row);
const reels = Array.from({ length: REEL_COUNT }, (_, reel) => reel);
const credits = new Intl.NumberFormat('en-US');
</script>

<template>
  <section class="paytable" aria-labelledby="paytable-title">
    <h2 id="paytable-title">Paytable</h2>
    <p class="note">
      Payouts are multiples of the line bet (the total bet divided by {{ PAYLINES.length }} lines). A line pays for
      {{ MIN_MATCH }} or more identical symbols in a row, starting from the first reel.
    </p>

    <ul class="symbols">
      <li v-for="symbol in symbols" :key="symbol.id" class="symbol">
        <span class="icon"><SymbolIcon :id="symbol.id" /></span>
        <span class="pays">
          <span v-for="(pay, index) in symbol.pays" :key="index">
            <span class="count">{{ MIN_MATCH + index }}×</span> {{ credits.format(pay) }}
          </span>
        </span>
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
  </section>
</template>

<style scoped>
.note {
  color: var(--muted);
  margin: 0 0 1rem;
}

.symbols,
.lines {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 0.6rem;
}

.symbols {
  grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr));
}

.symbol {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 0.85rem;
  padding: 0.4rem 0.9rem 0.4rem 0.5rem;
}

.icon {
  width: 3.25rem;
  height: 3.25rem;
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

h3 {
  margin: 1.5rem 0 0.75rem;
}

.lines {
  grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr));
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
  max-width: 7rem;
  color: var(--text);
}
</style>
