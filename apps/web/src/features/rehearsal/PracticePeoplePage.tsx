import {
  type PracticePersonDto,
  PracticePersonKind,
  REHEARSAL_PATH,
  sanitizeReturnTo,
} from '@ga-app/shared';
import { ChevronLeft, ChevronRight, Drama } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/AuthContext';
import { ApiError } from '@/lib/apiError';
import { cn } from '@/lib/cn';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useEnterRehearsal, usePracticePeople } from './queries';

/** Takes the place of the sign-in page in a rehearsal: choose who to play. */
export function PracticePeoplePage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const returnTo = sanitizeReturnTo(params.get('returnTo'));
  const { user } = useAuth();
  const people = usePracticePeople();
  const enter = useEnterRehearsal(returnTo);

  if (people.isLoading) return <Skeleton className="m-6 h-64" />;
  if (!people.data) return <CannotJoin error={people.error} returnTo={returnTo} />;

  const isTeam = ({ kind }: PracticePersonDto) =>
    kind === PracticePersonKind.CHAIR || kind === PracticePersonKind.SCRUTINEER;
  const groups = [
    { key: 'CHAIR', members: people.data.people.filter(isTeam) },
    { key: 'DELEGATE', members: people.data.people.filter((person) => !isTeam(person)) },
  ];
  return (
    <Page intro={t('rehearsal.whoText')}>
      <ErrorAlert error={enter.error} />
      {groups.map(({ key, members }) => (
        <section
          key={key}
          aria-labelledby={`people-${key}`}
          className="grid items-start gap-3 sm:grid-cols-[minmax(8rem,1fr)_minmax(0,3fr)] sm:gap-6"
        >
          <h2 id={`people-${key}`} className="text-lg font-semibold sm:pt-3">
            {t(`rehearsal.kinds.${key}`)}
          </h2>
          <ul>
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
      <a href="/" className={buttonVariants({ variant: 'link' })}>
        <ChevronLeft className="size-4" aria-hidden="true" />
        {t('rehearsal.backToApp')}
      </a>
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
        'group flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 px-3 py-3 text-left hover:bg-surface focus-visible:bg-surface disabled:cursor-default disabled:opacity-60 sm:px-4',
        isMe && 'bg-accent-surface',
      )}
    >
      <span className="min-w-0 wrap-anywhere">
        <span className="block font-semibold">{person.name}</span>
        <span className="block text-sm text-muted-foreground">
          {t(`rehearsal.about.${about}`, {
            country: person.country,
            proxies: new Intl.ListFormat(i18n.language).format(person.proxyFor),
          })}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-2">
        {(isMe || person.isTaken) && (
          <Badge variant={isMe ? 'default' : 'secondary'}>
            {t(isMe ? 'rehearsal.you' : 'rehearsal.taken')}
          </Badge>
        )}
        <ChevronRight
          className="size-4 text-muted-foreground group-hover:text-foreground"
          aria-hidden="true"
        />
      </span>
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

function Page({ children, intro }: { children: ReactNode; intro?: string }) {
  const { t } = useTranslation();
  return (
    <main className="mx-auto w-full max-w-4xl space-y-7 px-4 py-8 sm:px-6 sm:py-12">
      <div className="flex items-start gap-3 pb-5 sm:gap-4">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-control bg-warning-surface text-warning-text">
          <Drama className="size-5" aria-hidden="true" />
        </div>
        <PageHeader title={t('rehearsal.whoTitle')} intro={intro} />
      </div>
      {children}
    </main>
  );
}
