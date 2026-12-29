import { createContext, type ReactNode, useContext } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Link,
  type LinkProps,
  type Location,
  type NavigateOptions,
  useLocation,
  useNavigate,
} from 'react-router';
import { Dialog, DialogActions, DialogContent } from '@/components/ui/dialog';

const EditorBackground = createContext<Location | null>(null);

export function useEditorDialog() {
  return useContext(EditorBackground) !== null;
}

const addressOf = ({ pathname, search, hash }: Location) => `${pathname}${search}${hash}`;

/** Opens a form, or something to read, in a window above this page. */
export function EditorLink(props: Omit<LinkProps, 'state' | 'preventScrollReset'>) {
  const location = useLocation();
  // From inside a window, the page behind it stays where it is.
  const behind = useContext(EditorBackground);
  return (
    <Link
      {...props}
      state={{ editorBackground: behind ?? location, openedFrom: addressOf(location) }}
      preventScrollReset
    />
  );
}

export function EditorCancel({
  to,
  className,
  children,
}: Pick<LinkProps, 'to' | 'className' | 'children'>) {
  const inDialog = useEditorDialog();
  const navigate = useNavigate();
  if (!inDialog)
    return (
      <Link to={to} className={className}>
        {children}
      </Link>
    );
  return (
    <button type="button" className={className} onClick={() => navigate(-1)}>
      {children}
    </button>
  );
}

export function EditorActions({ children }: { children: ReactNode }) {
  const inDialog = useEditorDialog();
  if (inDialog) return <DialogActions>{children}</DialogActions>;
  return <div className="flex flex-wrap justify-end gap-2 pt-4">{children}</div>;
}

export function useEditorNavigate() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const background = useContext(EditorBackground);
  return (to: string, options?: NavigateOptions) => {
    if (!background) return navigate(to, options);
    if (to === state?.openedFrom) return navigate(-1);
    // What was just written can open in a window itself.
    return navigate(to, { ...options, replace: true, state: { editorBackground: background } });
  };
}

/** Closes the window. After a reload there is no page to go back to, only the one shown behind. */
export function useCloseWindow() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const behind = useContext(EditorBackground);
  return () => {
    if (state?.editorBackground || !behind) return navigate(-1);
    return navigate(behind, { replace: true, preventScrollReset: true });
  };
}

export function EditorDialog({
  background,
  isReading = false,
  children,
}: {
  background: Location;
  /** Something to read. Its own title names the window, and the page behind stays the same. */
  isReading?: boolean;
  children: ReactNode;
}) {
  return (
    <EditorBackground.Provider value={background}>
      <Window isReading={isReading}>{children}</Window>
    </EditorBackground.Provider>
  );
}

function Window({ isReading, children }: { isReading: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  const close = useCloseWindow();
  return (
    <Dialog open onOpenChange={(open) => !open && void close()}>
      <DialogContent
        label={isReading ? undefined : t('common.editorDialog')}
        className={isReading ? 'max-h-[92dvh] max-w-3xl' : 'max-w-3xl'}
      >
        {children}
      </DialogContent>
    </Dialog>
  );
}
