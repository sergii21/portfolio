import { onBeforeUnmount, onMounted, ref, shallowRef, type Ref } from 'vue';
import { Game, type GameSnapshot } from '../game/Game';
import { CryptoRng, SeededRng, type Rng } from '../game/rng';
import { PixiSlotView } from '../game/view/PixiSlotView';

const LOADING_SNAPSHOT: GameSnapshot = {
  phase: 'idle',
  balance: 0,
  lineBet: 0,
  totalBet: 0,
  lastWin: 0,
  canSpin: false,
  canLowerBet: false,
  canRaiseBet: false,
};

/** `?seed=42` in the URL makes the spin sequence reproducible; otherwise outcomes are random. */
function createRng(): Rng {
  const seed = new URLSearchParams(window.location.search).get('seed');
  return seed !== null && /^\d{1,9}$/.test(seed) ? new SeededRng(Number(seed)) : new CryptoRng();
}

/**
 * Bridges the game to Vue: mounts the PixiJS view into `host` and exposes the
 * game state as a reactive snapshot. The game objects themselves stay outside
 * Vue's reactivity, which must not wrap PixiJS instances in proxies.
 */
export function useGame(host: Ref<HTMLElement | null>) {
  const snapshot = shallowRef<GameSnapshot>(LOADING_SNAPSHOT);
  const ready = ref(false);
  const error = ref<string | null>(null);

  let game: Game | null = null;
  let view: PixiSlotView | null = null;
  let unsubscribe: (() => void) | null = null;
  let disposed = false;

  onMounted(async () => {
    if (!host.value) return;
    try {
      const created = await PixiSlotView.create(host.value);
      if (disposed) {
        created.destroy();
        return;
      }
      view = created;
      game = new Game(view, createRng());
      unsubscribe = game.events.on('change', (next) => (snapshot.value = next));
      snapshot.value = game.snapshot;
      ready.value = true;
    } catch (cause) {
      console.error(cause);
      error.value = 'The game could not start. Your browser may not support WebGL.';
    }
  });

  onBeforeUnmount(() => {
    disposed = true;
    unsubscribe?.();
    view?.destroy();
    game = null;
    view = null;
  });

  return {
    snapshot,
    ready,
    error,
    spin: () => void game?.spin(),
    changeBet: (step: -1 | 1) => game?.changeBet(step),
    reset: () => game?.resetBalance(),
  };
}
