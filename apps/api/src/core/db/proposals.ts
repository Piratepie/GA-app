interface Numbered {
  number: number | null;
  parent: { number: number | null } | null;
}

/** Such as P3, or P3-A1 for the first amendment to it. Null until it is published. */
export function proposalReference({ number, parent }: Numbered): string | null {
  if (number === null) return null;
  return parent ? `P${parent.number}-A${number}` : `P${number}`;
}
