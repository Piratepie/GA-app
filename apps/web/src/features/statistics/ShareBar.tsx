/** A thin bar next to a number that says the same, so it is hidden from screen readers. */
export function ShareBar({ value, max }: { value: number; max: number }) {
  return (
    <span className="mt-1 block h-1.5 rounded-full bg-slate-100" aria-hidden="true">
      <span
        className="block h-full rounded-full bg-primary"
        style={{ width: `${max === 0 ? 0 : (value / max) * 100}%` }}
      />
    </span>
  );
}
