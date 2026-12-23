import { useEffect } from 'react';
import { useSearchParams } from 'react-router';

/** Moves the screen, the keyboard and screen readers to what a link points at. */
export function goToElement(element: HTMLElement | null): void {
  element?.focus({ preventScroll: true });
  element?.scrollIntoView();
}

/**
 * For links to one item of a list, such as `?message=abc`: goes to the element with the id
 * `message-abc` once the list is there. Returns the id from the address, or `null`.
 */
export function useLinkedElement(name: string, isLoaded: boolean): string | null {
  const linkedId = useSearchParams()[0].get(name);
  useEffect(() => {
    if (isLoaded && linkedId) goToElement(document.getElementById(`${name}-${linkedId}`));
  }, [name, isLoaded, linkedId]);
  return linkedId;
}
