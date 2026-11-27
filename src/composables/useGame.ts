import { onBeforeUnmount, onMounted, ref, shallowRef, type Ref } from 'vue';
import type { SymbolId } from '../game/config';
import { DEMO_BIG_WIN_STOPS, DEMO_FREE_SPINS_STOPS } from '../game/demo';
import { Game, type GameSnapshot } from '../game/Game';
import { CryptoRng, SeededRng, type Rng } from '../game/rng';
import { WebAudioCues } from '../game/view/AudioCues';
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
  freeSpins: null,
  autoplayRemaining: 0,
  turbo: false,
};

const STORAGE_PREFIX = 'polygon-reels:';

/** Preferences survive a reload; storage can be unavailable (private mode), so failures are ignored. */
function loadFlag(name: string): boolean {
  try {
    return window.localStorage.getItem(STORAGE_PREFIX + name) === '1';
  } catch {
    return false;
  }
}

function saveFlag(name: string, value: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_PREFIX + name, value ? '1' : '0');
  } catch {
    // Not being able to remember a preference is not worth interrupting the game for.
  }
}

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
  const symbolImages = shallowRef<Readonly<Record<SymbolId, string>> | null>(null);
  const ready = ref(false);
  const error = ref<string | null>(null);
  const muted = ref(loadFlag('muted'));

  const audio = new WebAudioCues();
  audio.setMuted(muted.value);

  let game: Game | null = null;
  let view: PixiSlotView | null = null;
  let unsubscribe: (() => void) | null = null;
  let disposed = false;

  onMounted(async () => {
    if (!host.value) return;
    try {
      const created = await PixiSlotView.create(host.value, audio);
      if (disposed) {
        created.destroy();
        return;
      }
      view = created;
      game = new Game(view, createRng());
      game.setTurbo(loadFlag('turbo'));
      unsubscribe = game.events.on('change', (next) => (snapshot.value = next));
      snapshot.value = game.snapshot;
      symbolImages.value = view.symbolImages;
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
    audio.destroy();
    game = null;
    view = null;
  });

  /** Forces the next round to a known result, then plays it. Used by the reviewer shortcuts only. */
  function playDemo(stops: readonly number[]): void {
    if (!game?.snapshot.canSpin) return;
    audio.click();
    game.forceNextStops(stops);
    void game.spin();
  }

  return {
    snapshot,
    symbolImages,
    ready,
    error,
    muted,
    spin: () => void game?.spin(),
    changeBet: (step: -1 | 1) => {
      audio.click();
      game?.changeBet(step);
    },
    reset: () => game?.resetBalance(),
    startAutoplay: (rounds: number) => void game?.startAutoplay(rounds),
    setTurbo: (turbo: boolean) => {
      audio.click();
      saveFlag('turbo', turbo);
      game?.setTurbo(turbo);
    },
    setMuted: (value: boolean) => {
      muted.value = value;
      saveFlag('muted', value);
      audio.setMuted(value);
      audio.click();
    },
    demoFreeSpins: () => playDemo(DEMO_FREE_SPINS_STOPS),
    demoBigWin: () => playDemo(DEMO_BIG_WIN_STOPS),
  };
}
