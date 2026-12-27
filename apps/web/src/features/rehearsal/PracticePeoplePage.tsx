import { type PracticePersonDto, REHEARSAL_PATH, sanitizeReturnTo } from '@ga-app/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/AuthContext';
import { ApiError } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useEnterRehearsal, usePracticePeople } from './api';

/** Takes the place of the sign-in page in a rehearsal: choose who to play. */
export function PracticePeoplePage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [params] = useSearchParams();
  const returnTo = sanitizeReturnTo(params.get('returnTo'));
  const { user } = useAuth();
  const people = usePracticePeople();
  const enter = useEnterRehearsal(returnTo);

  if (people.isLoading) return <Skeleton className="m-6 h-64" />;
  if (!people.data) return <CannotJoin error={people.error} returnTo={returnTo} />;

  const isTeam = ({ kind }: PracticePersonDto) => kind === 'CHAIR' || kind === 'SCRUTINEER';
  const groups = [
    { key: 'CHAIR', members: people.data.people.filter(isTeam) },
    { key: 'DELEGATE', members: people.data.people.filter((person) => !isTeam(person)) },
  ];
  return (
    <Page>
      <p className="text-muted-foreground">{t('rehearsal.whoText')}</p>
      {enter.error && <Alert variant="error">{errorMessage(enter.error)}</Alert>}
      {groups.map(({ key, members }) => (
        <section key={key} aria-labelledby={`people-${key}`} className="space-y-3">
          <h2 id={`people-${key}`} className="text-lg font-semibold">
            {t(`rehearsal.kinds.${key}`)}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {members.map((person) => (
              <li key={person.id}>
                <PersonButton
                  person={person}
                  isMe={person.id === user?.id}
                  disabled={enter.isPending}
                  onChoose={() => enter.mutate(person.id)}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Page>
  );
}

function PersonButton({
  person,
  isMe,
  disabled,
  onChoose,
}: {
  person: PracticePersonDto;
  isMe: boolean;
  disabled: boolean;
  onChoose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const about = person.proxyFor.length > 0 ? 'DELEGATE_PROXY' : person.kind;
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onChoose}
      className={cn(
        'flex h-full min-h-11 w-full cursor-pointer items-start justify-between gap-3 rounded-xl border bg-background p-4 text-left hover:bg-surface disabled:cursor-default disabled:opacity-60',
        isMe ? 'border-primary' : 'border-input-border',
      )}
    >
      <span className="min-w-0">
        <span className="block font-semibold">{person.name}</span>
        <span className="block text-sm text-muted-foreground">
          {t(`rehearsal.about.${about}`, {
            country: person.country,
            proxies: new Intl.ListFormat(i18n.language).format(person.proxyFor),
          })}
        </span>
      </span>
      {(isMe || person.isTaken) && (
        <Badge variant={isMe ? 'default' : 'outline'} className="shrink-0">
          {t(isMe ? 'rehearsal.you' : 'rehearsal.taken')}
        </Badge>
      )}
    </button>
  );
}

function CannotJoin({ error, returnTo }: { error: unknown; returnTo: string }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const status = error instanceof ApiError ? error.status : null;
  const signIn = `/auth?returnTo=${encodeURIComponent(REHEARSAL_PATH + returnTo)}`;
  return (
    <Page>
      <p>
        {status === 401
          ? t('rehearsal.signInFirst')
          : status === 403
            ? t('rehearsal.notAllowed')
            : errorMessage(error)}
      </p>
      <a href={status === 401 ? signIn : '/'} className={buttonVariants()}>
        {t(status === 401 ? 'rehearsal.signIn' : 'rehearsal.backToApp')}
      </a>
    </Page>
  );
}

function Page({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8">
      <PageHeader title={t('rehearsal.whoTitle')} />
      {children}
    </main>
  );
}
