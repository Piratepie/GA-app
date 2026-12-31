import type { StartingOrganisationDto } from '@ga-app/shared';
import { useEffect, useState } from 'react';
import { wheelRotation } from './domain/wheel';

const SPIN_MS = 7_000;
const prefersNoMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The newest pick, and the wheel that turns to it on every screen that is open during the pick. */
export function usePickReveal(data: StartingOrganisationDto) {
  const newest = data.picks[0];
  // What was picked before this screen was opened is shown at once, without turning the wheel.
  const [revealedId, setRevealedId] = useState(newest?.id);
  const [spinMs] = useState(() => (prefersNoMotion() ? 0 : SPIN_MS));
  const isSpinning = newest !== undefined && newest.id !== revealedId;

  useEffect(() => {
    if (!isSpinning) return;
    const timer = setTimeout(() => setRevealedId(newest.id), spinMs);
    return () => clearTimeout(timer);
  }, [isSpinning, newest?.id, spinMs]);

  const organisations = newest?.organisations ?? data.organisations;
  const rotation = newest
    ? wheelRotation(
        organisations.findIndex(({ code }) => code === newest.code),
        organisations.length,
        data.picks.length,
      )
    : 0;
  return { newest, isSpinning, wheel: { organisations, rotation, spinMs } };
}
