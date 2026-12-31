/** Minutes and seconds, such as 4:05, and from an hour on also hours. A negative time has no sign. */
export function formatClock(seconds: number): string {
  const abs = Math.abs(seconds);
  const two = (value: number) => String(value).padStart(2, '0');
  const minutes = Math.floor(abs / 60);
  const rest = two(abs % 60);
  if (minutes < 60) return `${minutes}:${rest}`;
  return `${Math.floor(minutes / 60)}:${two(minutes % 60)}:${rest}`;
}
