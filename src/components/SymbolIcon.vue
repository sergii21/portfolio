<script setup lang="ts">
import { computed } from 'vue';
import { cssColor, SYMBOL_BY_ID, type SymbolId } from '../game/config';
import { shapeOutline, type Point } from '../game/shapes';

const props = defineProps<{ id: SymbolId }>();

const RADIUS = 32;
const FACET_RATIO = 0.52;

const toPoints = (outline: Point[]): string => outline.map((point) => `${point.x.toFixed(2)},${point.y.toFixed(2)}`).join(' ');

const symbol = computed(() => SYMBOL_BY_ID[props.id]);
const color = computed(() => cssColor(symbol.value.color));
const body = computed(() => shapeOutline(symbol.value.shape, RADIUS));
const facet = computed(() => shapeOutline(symbol.value.shape, RADIUS * FACET_RATIO));
</script>

<template>
  <svg class="symbol-icon" viewBox="-50 -50 100 100" role="img" :aria-label="symbol.label">
    <template v-if="body && facet">
      <polygon :points="toPoints(body)" :fill="color" stroke="#fff" stroke-width="4" stroke-linejoin="round" />
      <polygon :points="toPoints(facet)" fill="#fff" fill-opacity="0.3" />
    </template>
    <template v-else>
      <circle :r="RADIUS" :fill="color" stroke="#fff" stroke-width="4" />
      <circle :r="RADIUS * FACET_RATIO" fill="#fff" fill-opacity="0.3" />
    </template>
  </svg>
</template>

<style scoped>
.symbol-icon {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
