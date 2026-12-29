const TURNS_PER_PICK = 6;

/** Where each part of the wheel begins and how wide it is, in degrees clockwise from the top. */
export function sliceAngle(count: number): number {
  return 360 / count;
}

/**
 * How far the wheel has turned when the arrow at the top points at the middle of a slice. Every
 * pick of the event adds full turns, so that a new pick always turns the wheel forward.
 */
export function wheelRotation(index: number, count: number, pickNumber: number): number {
  return pickNumber * TURNS_PER_PICK * 360 - (index + 0.5) * sliceAngle(count);
}

/** Whether this place is in the left half, in degrees clockwise from the top. */
export function isAtLeft(degrees: number): boolean {
  const onCircle = ((Math.round(degrees) % 360) + 360) % 360;
  return onCircle > 180;
}

/** The outline of one slice, for a wheel with this radius around 0,0. */
export function slicePath(index: number, count: number, radius: number): string {
  const point = (degrees: number) => {
    const radians = ((degrees - 90) * Math.PI) / 180;
    return `${(radius * Math.cos(radians)).toFixed(3)} ${(radius * Math.sin(radians)).toFixed(3)}`;
  };
  const angle = sliceAngle(count);
  return `M0 0L${point(index * angle)}A${radius} ${radius} 0 0 1 ${point((index + 1) * angle)}Z`;
}

/** Neighbours never share a colour, also where the last slice meets the first. */
export function sliceColor(index: number, count: number, colors: number): number {
  const isLastNextToSame = index === count - 1 && index > 0 && index % colors === 0;
  return isLastNextToSame ? 2 : index % colors;
}
