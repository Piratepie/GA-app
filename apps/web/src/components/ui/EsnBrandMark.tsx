/**
 * The ESN star, with the exact shape and colours of the Visual Identity Manual (page 7). The manual
 * forbids changing it: no effects, rotation, outline or other colours. Keep a quarter of its width
 * free around it and show it once per screen, never as decoration. See docs/visual-style.md.
 */
const ARMS = [
  {
    fill: '#7ac143',
    d: 'M 36.8 1.6 L 36.8 20.42 L 34.66 25.6 L 29.34 25.6 L 27.2 20.42 L 27.2 1.6 C 27.2 0.72 27.92 0 28.8 0 L 35.2 0 C 36.08 0 36.8 0.72 36.8 1.6 ',
  },
  {
    fill: '#00aeef',
    d: 'M 13.93 7.5 L 27.2 20.41 L 29.35 25.6 L 25.6 29.35 L 20.42 27.2 L 7.5 13.93 C 6.89 13.31 6.9 12.3 7.52 11.68 L 11.68 7.52 C 12.3 6.9 13.31 6.89 13.93 7.5 ',
  },
  {
    fill: '#ec008c',
    d: 'M 1.6 27.2 L 20.42 27.2 L 25.6 29.34 L 25.6 34.66 L 20.42 36.8 L 1.6 36.8 C 0.72 36.8 0 36.08 0 35.2 L 0 28.8 C 0 27.92 0.72 27.2 1.6 27.2 ',
  },
  {
    fill: '#f47b20',
    d: 'M 7.15 50.06 L 20.42 36.8 L 25.6 34.64 L 29.35 38.4 L 27.2 43.58 L 13.9 56.53 C 13.28 57.13 12.31 57.14 11.69 56.56 L 7.19 52.36 C 6.53 51.74 6.51 50.7 7.15 50.06 ',
  },
  {
    fill: '#00aeef',
    d: 'M 27.2 62.39 L 27.2 43.58 L 29.34 38.4 L 34.66 38.4 L 36.8 43.58 L 36.8 62.39 C 36.8 63.28 36.08 64 35.2 64 L 28.8 64 C 27.92 64 27.2 63.28 27.2 62.39 ',
  },
  {
    fill: '#7ac143',
    d: 'M 50.07 56.5 L 36.8 43.58 L 34.65 38.4 L 38.4 34.65 L 43.58 36.8 L 56.5 50.07 C 57.1 50.69 57.1 51.7 56.48 52.31 L 52.31 56.48 C 51.7 57.1 50.69 57.1 50.07 56.5 ',
  },
  {
    fill: '#f47b20',
    d: 'M 62.4 36.8 L 43.58 36.8 L 38.4 34.66 L 38.4 29.34 L 43.58 27.2 L 62.4 27.2 C 63.28 27.2 64 27.92 64 28.8 L 64 35.2 C 64 36.08 63.28 36.8 62.4 36.8 ',
  },
  {
    fill: '#ec008c',
    d: 'M 56.5 13.93 L 43.58 27.2 L 38.4 29.35 L 34.65 25.6 L 36.8 20.41 L 50.07 7.5 C 50.69 6.89 51.7 6.9 52.31 7.52 L 56.48 11.68 C 57.1 12.3 57.1 13.31 56.5 13.93 ',
  },
] as const;

export function EsnBrandMark({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {ARMS.map((arm) => (
        <path key={arm.d} fill={arm.fill} d={arm.d} />
      ))}
    </svg>
  );
}
