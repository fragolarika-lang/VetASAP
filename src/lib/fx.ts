// Tiny event bus for one-shot, vet-themed animations rendered by <FxLayer/>.

export type FxKind =
  | 'treats' // favorite: bones, hearts and pills burst out of the star
  | 'heartbeat' // favorite: ECG line sweeps across the card
  | 'pawTrail' // swipe right / left: paw prints walk off the screen
  | 'woof' // alert added / author followed: speech bubble
  | 'cone'; // swipe left: a cone of shame drops and wobbles

export interface Fx {
  id: number;
  kind: FxKind;
  x: number;
  y: number;
  /** width for heartbeat, direction for paw trails */
  w?: number;
  dir?: 1 | -1;
  text?: string;
}

type Listener = (fx: Fx) => void;
const listeners = new Set<Listener>();
let next = 0;

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function emitFx(fx: Omit<Fx, 'id'>) {
  if (reduced()) return;
  const e = { ...fx, id: ++next };
  listeners.forEach((l) => l(e));
}

export function onFx(l: Listener) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** Centre of an element in viewport coordinates. */
export function centerOf(el: Element | null | undefined) {
  const r = el?.getBoundingClientRect();
  return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, r } : { x: window.innerWidth / 2, y: window.innerHeight / 2, w: 300, r: undefined };
}
