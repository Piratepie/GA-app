import { useEffect } from 'react';
import { useAppTitle } from './PublicConfigContext';

/** Names the browser tab after the page, so that tabs, bookmarks and the history differ. */
export function usePageTitle(title: string) {
  const appTitle = useAppTitle();
  useEffect(() => {
    // A window gives the page behind it its title back.
    const before = document.title;
    document.title = `${title} - ${appTitle}`;
    return () => {
      document.title = before;
    };
  }, [title, appTitle]);
}
