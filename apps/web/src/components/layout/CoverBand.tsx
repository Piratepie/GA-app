import { cn } from '@/lib/cn';

const COLORS = ['bg-esn-dark-blue', 'bg-esn-pink', 'bg-esn-cyan', 'bg-esn-green', 'bg-esn-orange'];

/**
 * The five ESN colours, as on the cover of the Visual Identity Manual: along the top on a phone and
 * down the right side on wider screens. Only for pages outside the menu, such as the login page.
 * With `wide` they fill the right quarter of a laptop screen.
 */
export function CoverBand({ wide = false }: { wide?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'flex h-2 w-full sm:fixed sm:inset-y-0 sm:right-0 sm:h-auto sm:w-4 sm:flex-col',
        wide && 'lg:w-[25vw]',
      )}
    >
      {COLORS.map((color) => (
        <div key={color} className={`flex-1 ${color}`} />
      ))}
    </div>
  );
}
