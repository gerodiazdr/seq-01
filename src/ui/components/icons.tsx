/** Pictogramas geométricos propios: SVG inline, trazo de 1,5 px, color = currentColor. */

type IconProps = { size?: number };

const svg = (size: number, viewBox: number) => ({
  width: size,
  height: size,
  viewBox: `0 0 ${viewBox} ${viewBox}`,
  'aria-hidden': true,
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
});

export function IconPlay({ size = 14 }: IconProps) {
  return (
    <svg {...svg(size, 14)}>
      <path d="M3.5 2.2 L11.8 7 L3.5 11.8 Z" fill="currentColor" />
    </svg>
  );
}

export function IconStop({ size = 14 }: IconProps) {
  return (
    <svg {...svg(size, 14)}>
      <rect x="3" y="3" width="8" height="8" strokeLinecap="butt" strokeLinejoin="miter" />
    </svg>
  );
}

export function IconRec({ size = 14, color }: IconProps & { color: string }) {
  return (
    <svg {...svg(size, 14)}>
      <circle cx="7" cy="7" r="4.5" fill={color} stroke="none" />
    </svg>
  );
}

export function IconFolder({ size = 16 }: IconProps) {
  return (
    <svg {...svg(size, 16)}>
      <path d="M2 4 H6.2 L7.6 5.6 H14 V12.5 H2 Z" />
    </svg>
  );
}

export function IconExport({ size = 16 }: IconProps) {
  return (
    <svg {...svg(size, 16)}>
      <path d="M8 2.5 V9.6 M4.8 6.5 L8 9.7 L11.2 6.5 M3 13 H13" />
    </svg>
  );
}

export function IconKeyboard({ size = 16 }: IconProps) {
  return (
    <svg {...svg(size, 16)}>
      <rect x="1.75" y="4" width="12.5" height="8" rx="1" />
      <path d="M4.5 6.8 H4.6 M7 6.8 H7.1 M9.5 6.8 H9.6 M12 6.8 H12.1 M5 9.4 H11" />
    </svg>
  );
}

export function IconChevron({ size = 10, dir }: IconProps & { dir: 'left' | 'right' }) {
  return (
    <svg {...svg(size, 10)}>
      <path d={dir === 'left' ? 'M6.5 1.5 L3 5 L6.5 8.5' : 'M3.5 1.5 L7 5 L3.5 8.5'} />
    </svg>
  );
}
