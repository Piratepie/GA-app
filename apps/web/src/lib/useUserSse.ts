import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useAuth } from './AuthContext';

export function useUserSse(): void {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const hasOpenedOnceRef = useRef(false);

  useEffect(() => {
    if (!isAuthenticated || typeof EventSource === 'undefined') {
      hasOpenedOnceRef.current = false;
      return;
    }

    const eventSource = new EventSource('/api/v1/sse/user', { withCredentials: true });

    eventSource.onopen = () => {
      if (hasOpenedOnceRef.current) {
        void queryClient.invalidateQueries({ queryKey: ['configurations'] });
        void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      }
      hasOpenedOnceRef.current = true;
    };

    const handleConfigUpdated = () => {
      void queryClient.invalidateQueries({ queryKey: ['configurations'] });
    };

    const handleUserUpdated = () => {
      void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
    };

    const handleVotingStarted = () => {
      void queryClient.invalidateQueries({ queryKey: ['voting'] });
    };

    eventSource.addEventListener('config.updated', handleConfigUpdated);
    eventSource.addEventListener('user.updated', handleUserUpdated);
    eventSource.addEventListener('voting.session.started', handleVotingStarted);

    return () => {
      eventSource.removeEventListener('config.updated', handleConfigUpdated);
      eventSource.removeEventListener('user.updated', handleUserUpdated);
      eventSource.removeEventListener('voting.session.started', handleVotingStarted);
      eventSource.close();
    };
  }, [isAuthenticated, queryClient]);
}
