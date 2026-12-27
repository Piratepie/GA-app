import type { PickedOrganisation } from '@ga-app/shared';
import { isAtLeft, sliceAngle, sliceColor, slicePath } from './wheel';

const RADIUS = 100;
const MAX_NAME_LENGTH = 16;
const DARK = '#000000';
const COLORS = [
  { fill: 'var(--esn-dark-blue)', text: '#ffffff' },
  { fill: 'var(--esn-cyan)', text: DARK },
  { fill: 'var(--esn-pink)', text: DARK },
  { fill: 'var(--esn-green)', text: DARK },
  { fill: 'var(--esn-orange)', text: DARK },
] as const;

const shorten = (name: string) =>
  name.length > MAX_NAME_LENGTH ? `${name.slice(0, MAX_NAME_LENGTH - 1).trim()}…` : name;

/** Only a picture: the result is written next to it, for everybody who cannot see the wheel. */
export function Wheel({
  organisations,
  rotation,
  spinMs,
}: {
  organisations: readonly PickedOrganisation[];
  rotation: number;
  spinMs: number;
}) {
  const count = organisations.length;
  const angle = sliceAngle(count);
  // As high as the slice allows at the edge, and never too long for the name to fit.
  const fontSize = Math.min(7, RADIUS * 0.6 * ((angle * Math.PI) / 180));

  return (
    <svg
      viewBox="-104 -112 208 216"
      className="mx-auto h-auto max-h-[75vh] w-full max-w-[72vh]"
      aria-hidden="true"
      data-testid="wheel"
    >
      <g
        style={{
          transform: `rotate(${rotation}deg)`,
          transition: `transform ${spinMs}ms cubic-bezier(0.15, 0.6, 0.1, 1)`,
        }}
      >
        <circle r={RADIUS + 2} className="fill-foreground" />
        {organisations.map(({ code, name }, index) => {
          const color = COLORS[sliceColor(index, count, COLORS.length)] ?? COLORS[0];
          const middle = (index + 0.5) * angle;
          // At the left side, turn the name around, so that nobody has to read upside down.
          const isLeft = isAtLeft(middle + rotation);
          return (
            <g key={code}>
              {count === 1 ? (
                <circle r={RADIUS} fill={color.fill} />
              ) : (
                <path
                  d={slicePath(index, count, RADIUS)}
                  fill={color.fill}
                  stroke="#ffffff"
                  strokeWidth={0.4}
                />
              )}
              <text
                transform={`rotate(${middle + (isLeft ? 90 : -90)})`}
                x={isLeft ? 7 - RADIUS : RADIUS - 7}
                textAnchor={isLeft ? 'start' : 'end'}
                dominantBaseline="central"
                fontSize={fontSize}
                fontWeight={600}
                fill={color.text}
              >
                {shorten(name)}
              </text>
            </g>
          );
        })}
        <circle r={12} className="fill-foreground" />
      </g>
      <path d="M-6 -111H6L0 -96Z" className="fill-foreground stroke-background" strokeWidth={1.5} />
    </svg>
  );
}
