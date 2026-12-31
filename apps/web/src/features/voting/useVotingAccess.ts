import { useAuth } from '@/lib/AuthContext';

/** The GA CT manages every vote. Scrutineers and auditors check them: they see all and change nothing. */
export function useVotingAccess() {
  const { can } = useAuth();
  return { canManage: can('voting.manage'), canCheck: can('voting.view') };
}
