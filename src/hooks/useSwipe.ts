import { useRef, useState, type PointerEvent } from 'react';

const THRESHOLD = 110;

/**
 * Horizontal swipe on a card (touch, pen or mouse drag). Vertical drags are
 * left to the page so the feed still scrolls.
 */
export function useSwipe(onSwipe: (dir: 1 | -1) => void, enabled = true, shouldFly: (dir: 1 | -1) => boolean = () => true) {
  const [dx, setDx] = useState(0);
  const [leaving, setLeaving] = useState<0 | 1 | -1>(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number; t: number; locked: 'x' | 'y' | null; id: number } | null>(null);

  const go = (dir: 1 | -1) => {
    if (!shouldFly(dir)) {
      setDx(0);
      onSwipe(dir);
      return;
    }
    setLeaving(dir);
    setTimeout(() => {
      onSwipe(dir);
      setLeaving(0);
      setDx(0);
    }, 220);
  };

  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    if (!enabled || leaving) return;
    if ((e.target as HTMLElement).closest('a,button,input,select,textarea')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    start.current = { x: e.clientX, y: e.clientY, t: Date.now(), locked: null, id: e.pointerId };
  };

  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    const mx = e.clientX - s.x;
    const my = e.clientY - s.y;
    if (!s.locked) {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      s.locked = Math.abs(mx) > Math.abs(my) * 1.2 ? 'x' : 'y';
      if (s.locked === 'x') {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        setDragging(true);
      }
    }
    if (s.locked === 'x') {
      e.preventDefault();
      setDx(mx);
    }
  };

  const finish = (e: PointerEvent<HTMLElement>) => {
    const s = start.current;
    start.current = null;
    setDragging(false);
    if (!s || s.locked !== 'x') {
      setDx(0);
      return;
    }
    const mx = e.clientX - s.x;
    const v = Math.abs(mx) / Math.max(1, Date.now() - s.t);
    if (Math.abs(mx) > THRESHOLD || (Math.abs(mx) > 50 && v > 0.6)) {
      go(mx > 0 ? 1 : -1);
    } else setDx(0);
  };

  /** Trigger the same animation from a button. */
  const fling = (dir: 1 | -1) => {
    if (leaving) return;
    go(dir);
  };

  const offset = leaving ? leaving * (typeof window !== 'undefined' ? window.innerWidth : 800) : dx;
  const style = {
    transform: offset ? `translateX(${offset}px) rotate(${offset / 28}deg)` : undefined,
    transition: dragging ? 'none' : 'transform .22s ease, opacity .22s ease',
    opacity: leaving ? 0 : 1,
  };
  const intent: 0 | 1 | -1 = dx > 40 || leaving === 1 ? 1 : dx < -40 || leaving === -1 ? -1 : 0;
  const progress = Math.min(1, Math.abs(dx) / THRESHOLD);

  return {
    bind: { onPointerDown, onPointerMove, onPointerUp: finish, onPointerCancel: finish },
    style,
    intent,
    progress,
    fling,
  };
}
