import type { VotingSessionDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/lib/AuthContext';
import { roleInVote, VotingRole } from '../domain/access';

/** Says why somebody sees this page, and what they can do on it. An administrator knows. */
export function RoleNote({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { isAdmin } = useAuth();
  const role = roleInVote(session, isAdmin);
  if (role === VotingRole.Admin) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
      <b className="text-foreground">{t(`voting.role.${role}.name`)}</b>
      <span>
        {t(`voting.role.${role}.text`, {
          actions: session.myPermissions.map((action) => t(`voting.can.${action}`)).join(', '),
        })}
      </span>
    </p>
  );
}
