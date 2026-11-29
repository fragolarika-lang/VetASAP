import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };

const base = ({ size = 22, ...rest }: P) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.9,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  ...rest,
});

export const IconFeed = (p: P) => (
  <svg {...base(p)}><rect x="4" y="3.5" width="16" height="7" rx="2" /><rect x="4" y="13.5" width="16" height="7" rx="2" /></svg>
);
export const IconSearch = (p: P) => (
  <svg {...base(p)}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></svg>
);
export const IconStar = ({ filled, ...p }: P & { filled?: boolean }) => (
  <svg {...base(p)} fill={filled ? 'currentColor' : 'none'}><path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" /></svg>
);
export const IconBell = (p: P) => (
  <svg {...base(p)}><path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></svg>
);
export const IconUser = (p: P) => (
  <svg {...base(p)}><circle cx="12" cy="8.5" r="3.8" /><path d="M4.5 20c1.2-3.6 4-5.3 7.5-5.3s6.3 1.7 7.5 5.3" /></svg>
);
export const IconSidebar = (p: P) => (
  <svg {...base(p)}><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><path d="M9.5 4.5v15M5.8 8h1.6M5.8 11h1.6M5.8 14h1.6" /></svg>
);
export const IconShare = (p: P) => (
  <svg {...base(p)}><path d="M12 15V3.8M8 7.5l4-4 4 4" /><path d="M7 11H5.5v9h13v-9H17" /></svg>
);
export const IconThumbUp = (p: P) => (
  <svg {...base(p)}><path d="M7.5 10.5v9H4.5v-9zM7.5 10.5l3.8-6.8c1.4 0 2.2 1 2 2.4l-.6 3.4h5.5c1.2 0 2 1 1.8 2.2l-1.3 6.2c-.2 1-1 1.6-2 1.6H7.5" /></svg>
);
export const IconThumbDown = (p: P) => (
  <svg {...base(p)}><path d="M7.5 13.5v-9H4.5v9zM7.5 13.5l3.8 6.8c1.4 0 2.2-1 2-2.4l-.6-3.4h5.5c1.2 0 2-1 1.8-2.2l-1.3-6.2c-.2-1-1-1.6-2-1.6H7.5" /></svg>
);
export const IconSparkle = (p: P) => (
  <svg {...base(p)}><path d="M12 3.5c.6 4 2.5 6 6.5 6.5-4 .6-5.9 2.5-6.5 6.5-.6-4-2.5-5.9-6.5-6.5 4-.5 5.9-2.5 6.5-6.5zM18.5 15.5c.3 1.6 1 2.3 2.5 2.5-1.5.3-2.2 1-2.5 2.5-.3-1.5-1-2.2-2.5-2.5 1.5-.2 2.2-.9 2.5-2.5z" /></svg>
);
export const IconClose = (p: P) => (
  <svg {...base(p)}><path d="M6 6l12 12M18 6 6 18" /></svg>
);
export const IconChevron = (p: P) => (
  <svg {...base(p)}><path d="m9 5 7 7-7 7" /></svg>
);
export const IconExternal = (p: P) => (
  <svg {...base(p)}><path d="M14 4.5h5.5V10M19.5 4.5 11 13M17 14v4.5a1 1 0 0 1-1 1H5.5a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1H10" /></svg>
);
export const IconCards = (p: P) => (
  <svg {...base(p)}><rect x="6.5" y="4" width="11" height="15.5" rx="2.2" transform="rotate(8 12 12)" /><rect x="5" y="4" width="11" height="15.5" rx="2.2" transform="rotate(-6 10 12)" /></svg>
);
export const IconList = (p: P) => (
  <svg {...base(p)}><path d="M8.5 6.5h11M8.5 12h11M8.5 17.5h11" /><circle cx="4.7" cy="6.5" r=".8" fill="currentColor" /><circle cx="4.7" cy="12" r=".8" fill="currentColor" /><circle cx="4.7" cy="17.5" r=".8" fill="currentColor" /></svg>
);
export const IconRefresh = (p: P) => (
  <svg {...base(p)}><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4" /></svg>
);
export const IconMail = (p: P) => (
  <svg {...base(p)}><rect x="3.5" y="5.5" width="17" height="13" rx="2" /><path d="m4 7 8 6 8-6" /></svg>
);
export const IconGlobe = (p: P) => (
  <svg {...base(p)}><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.4 2.3 3.5 5.2 3.5 8.5s-1.1 6.2-3.5 8.5c-2.4-2.3-3.5-5.2-3.5-8.5s1.1-6.2 3.5-8.5z" /></svg>
);
export const IconPin = (p: P) => (
  <svg {...base(p)}><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></svg>
);
export const IconPlus = (p: P) => (
  <svg {...base(p)}><path d="M12 5v14M5 12h14" /></svg>
);
export const IconTrash = (p: P) => (
  <svg {...base(p)}><path d="M4.5 7h15M9.5 7V4.8h5V7M6.5 7l.9 12.2c.1.8.7 1.3 1.5 1.3h6.2c.8 0 1.4-.5 1.5-1.3L17.5 7" /></svg>
);

export const OrcidLogo = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
    <circle cx="12" cy="12" r="12" fill="#A6CE39" />
    <path fill="#fff" d="M8.2 17.6H6.7V7.4h1.5zM7.45 6.2a.95.95 0 1 1 0-1.9.95.95 0 0 1 0 1.9zM10.2 7.4h4c3.8 0 5.5 2.7 5.5 5.1 0 2.6-2.1 5.1-5.5 5.1h-4zm1.5 8.9h2.4c3.4 0 4.1-2.6 4.1-3.8 0-2-1.3-3.8-4.2-3.8h-2.3z" />
  </svg>
);
