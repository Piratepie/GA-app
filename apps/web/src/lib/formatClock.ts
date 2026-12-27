/** Minutes and seconds, such as 4:05. A negative time has no sign. */
export function formatClock(seconds: number): string {
  const abs = Math.abs(seconds);
  return `${Math.floor(abs / 60)}:${String(abs % 60).padStart(2, '0')}`;
}
