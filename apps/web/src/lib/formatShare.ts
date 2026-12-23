/** A part of all votes for on the screen, such as 3.036%. Only the display is rounded. */
export function formatShare(weight: number, totalWeight: number): string {
  return new Intl.NumberFormat(undefined, {
    style: 'percent',
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  }).format(totalWeight === 0 ? 0 : weight / totalWeight);
}
