import { useEffect, useRef, useState } from 'react';

/** Opens and closes a menu. It closes on Escape and on a click or focus outside `container`. */
export function useMenu<Container extends HTMLElement>() {
  const container = useRef<Container>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const closeOutside = (event: Event) => {
      if (event.target instanceof Node && !container.current?.contains(event.target)) {
        setIsOpen(false);
      }
    };
    // Closing can make the page shorter. That has to wait until the click has landed, or the
    // button under the finger moves away and nothing happens.
    const closeAfterClick = (event: Event) => setTimeout(() => closeOutside(event));
    const closeOnTab = (event: KeyboardEvent) => {
      if (event.key === 'Tab') closeOutside(event);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setIsOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerup', closeAfterClick);
    document.addEventListener('keyup', closeOnTab);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerup', closeAfterClick);
      document.removeEventListener('keyup', closeOnTab);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen]);

  return { container, button, isOpen, setIsOpen };
}
