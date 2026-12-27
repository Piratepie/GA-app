import { useEffect } from 'react';
import { useAppTitle } from './PublicConfigContext';

/** Names the browser tab after the page, so that tabs, bookmarks and the history differ. */
export function usePageTitle(title: string) {
  const appTitle = useAppTitle();
  useEffect(() => {
    document.title = `${title} - ${appTitle}`;
    return () => {
      document.title = appTitle;
    };
  }, [title, appTitle]);
}
