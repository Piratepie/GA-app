import { useAuth } from '@/lib/AuthContext';

/** What somebody may do with what others wrote. On the page Now people only take part. */
export function useViewer(isInNow: boolean) {
  const { user, can } = useAuth();
  return {
    isManager: can('topics.manage') && !isInNow,
    isReviewer: can('topics.review') && !isInNow,
    isBanned: user?.isBanned ?? false,
  };
}

export type Viewer = ReturnType<typeof useViewer>;
