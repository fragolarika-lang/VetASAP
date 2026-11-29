import { useEffect, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { onFx, type Fx } from '../lib/fx';

const LIFETIME: Record<Fx['kind'], number> = { treats: 1100, heartbeat: 1300, pawTrail: 1500, woof: 1300, cone: 1400 };
const TREATS = ['🦴', '❤️', '💊', '🦴', '⭐', '🩺', '❤️', '🦴', '💉', '🐾'];

function Paw({ color }: { color: string }) {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden>
      <g fill={color}>
        <ellipse cx="12" cy="15.5" rx="5" ry="4.2" />
        <ellipse cx="5.6" cy="10" rx="2.1" ry="2.7" transform="rotate(-18 5.6 10)" />
        <ellipse cx="9.4" cy="6.4" rx="2.1" ry="2.8" />
        <ellipse cx="14.6" cy="6.4" rx="2.1" ry="2.8" />
        <ellipse cx="18.4" cy="10" rx="2.1" ry="2.7" transform="rotate(18 18.4 10)" />
      </g>
    </svg>
  );
}

function render(fx: Fx) {
  switch (fx.kind) {
    case 'treats':
      return TREATS.map((t, i) => {
        const angle = (i / TREATS.length) * Math.PI * 2 + Math.random() * 0.4;
        const dist = 60 + Math.random() * 50;
        const style = {
          left: fx.x,
          top: fx.y,
          '--dx': `${Math.cos(angle) * dist}px`,
          '--dy': `${Math.sin(angle) * dist - 30}px`,
          '--rot': `${(Math.random() - 0.5) * 140}deg`,
          animationDelay: `${i * 12}ms`,
        } as CSSProperties;
        return (
          <span key={i} className="fx-treat" style={style}>
            {t}
          </span>
        );
      });
    case 'heartbeat': {
      const w = Math.min(fx.w ?? 320, 640);
      return (
        <svg className="fx-ecg" style={{ left: fx.x - w / 2, top: fx.y - 30 }} width={w} height="60" viewBox={`0 0 ${w} 60`} aria-hidden>
          <path
            d={`M0 30 H${w * 0.3} L${w * 0.36} 10 L${w * 0.44} 54 L${w * 0.5} 22 L${w * 0.54} 30 H${w * 0.62} L${w * 0.65} 24 L${w * 0.68} 30 H${w}`}
            fill="none"
            stroke="#e5484d"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={100}
          />
        </svg>
      );
    }
    case 'pawTrail': {
      const dir = fx.dir ?? 1;
      const color = dir === 1 ? '#1f9d55' : '#a1a1aa';
      return Array.from({ length: 7 }, (_, i) => {
        const style = {
          left: fx.x + dir * i * 46,
          top: fx.y + (i % 2 ? 14 : -14),
          transform: `translate(-50%, -50%) rotate(${dir * 90}deg)`,
          animationDelay: `${i * 110}ms`,
        } as CSSProperties;
        return (
          <span key={i} className="fx-paw" style={style}>
            <Paw color={color} />
          </span>
        );
      });
    }
    case 'woof':
      return (
        <span className="fx-woof" style={{ left: fx.x, top: fx.y }}>
          {fx.text ?? 'Woof!'}
        </span>
      );
    case 'cone':
      return (
        <span className="fx-cone" style={{ left: fx.x, top: fx.y }} aria-hidden>
          <svg width="70" height="56" viewBox="0 0 70 56">
            <path d="M8 6 L62 6 L50 50 L20 50 Z" fill="#e9ecef" stroke="#adb5bd" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M14 18 H56 M18 32 H52" stroke="#ced4da" strokeWidth="2" />
            <ellipse cx="35" cy="50" rx="15" ry="4" fill="#adb5bd" />
          </svg>
          <span className="fx-cone-label">less of this</span>
        </span>
      );
  }
}

/** Renders short-lived celebratory animations above everything else. */
export function FxLayer() {
  const [items, setItems] = useState<Fx[]>([]);

  useEffect(
    () =>
      onFx((fx) => {
        setItems((list) => [...list, fx]);
        setTimeout(() => setItems((list) => list.filter((f) => f.id !== fx.id)), LIFETIME[fx.kind] + 200);
      }),
    [],
  );

  if (!items.length) return null;
  return createPortal(
    <div className="fx-layer" aria-hidden>
      {items.map((fx) => (
        <div key={fx.id}>{render(fx)}</div>
      ))}
    </div>,
    document.body,
  );
}
