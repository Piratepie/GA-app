import { useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { type Location, useBlocker } from 'react-router';

/** The sections of Configurations have the same path and differ in `tab`. */
const placeOf = ({ pathname, search }: Location) =>
  `${pathname} ${new URLSearchParams(search).get('tab') ?? ''}`;

/**
 * Asks before somebody leaves a page with unsaved work, by a link, the back button or closing the tab.
 * Navigation from code, such as after saving, is never held up.
 */
export function useUnsavedGuard() {
  const { t } = useTranslation();
  const isChanged = useRef(false);
  const question = t('common.unsavedChanges');

  useBlocker(({ historyAction, currentLocation, nextLocation }) => {
    const leaves = historyAction === 'POP' && placeOf(currentLocation) !== placeOf(nextLocation);
    return leaves && isChanged.current && !window.confirm(question);
  });

  useEffect(() => {
    const onClose = (event: BeforeUnloadEvent) => {
      if (isChanged.current) event.preventDefault();
    };
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!isChanged.current || !(link instanceof HTMLAnchorElement)) return;
      const staysHere =
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        link.target === '_blank' ||
        link.hasAttribute('download') ||
        !link.protocol.startsWith('http') ||
        (link.pathname === window.location.pathname && link.hash !== '');
      if (staysHere) return;
      if (window.confirm(question)) {
        isChanged.current = false;
      } else {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', onClose);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onClose);
      document.removeEventListener('click', onClick, true);
    };
  }, [question]);

  return {
    markChanged: useCallback(() => {
      isChanged.current = true;
    }, []),
    markSaved: useCallback(() => {
      isChanged.current = false;
    }, []),
  };
}
