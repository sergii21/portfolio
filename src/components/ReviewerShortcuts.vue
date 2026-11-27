<script setup lang="ts">
defineProps<{ enabled: boolean }>();
const emit = defineEmits<{ freeSpins: []; bigWin: [] }>();
</script>

<template>
  <section class="shortcuts" aria-labelledby="shortcuts-title">
    <div>
      <h2 id="shortcuts-title">Reviewer shortcuts</h2>
      <p>
        Features are rare by design. These buttons fix the result of the next spin so you can see each one without
        waiting. They are a demo and QA aid; normal spins are always random.
      </p>
    </div>
    <div class="buttons">
      <button type="button" :disabled="!enabled" data-testid="demo-free-spins" @click="emit('freeSpins')">Trigger free spins</button>
      <button type="button" :disabled="!enabled" data-testid="demo-big-win" @click="emit('bigWin')">Show a mega win</button>
    </div>
  </section>
</template>

<style scoped>
.shortcuts {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem 1.5rem;
  flex-wrap: wrap;
  padding: 1rem 1.25rem;
  background: var(--surface);
  border: 1px dashed var(--border-strong);
  border-radius: 1.1rem;
}

.shortcuts > div:first-child {
  flex: 1 1 18rem;
}

h2 {
  font-size: 1.05rem;
  margin-bottom: 0.25rem;
}

p {
  margin: 0;
  color: var(--muted);
  font-size: 0.92rem;
}

.buttons {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

button {
  padding: 0.6rem 1rem;
  border-radius: 0.75rem;
  border: 1px solid var(--accent);
  background: rgba(250, 204, 21, 0.1);
  color: var(--accent);
  font-size: 0.92rem;
  font-weight: 700;
  cursor: pointer;
}

button:hover:not(:disabled) {
  background: rgba(250, 204, 21, 0.2);
}

button:disabled {
  opacity: 0.4;
  cursor: default;
}
</style>
