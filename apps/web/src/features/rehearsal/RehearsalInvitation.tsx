import { Drama } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { buttonVariants } from '@/components/ui/button';
import { REHEARSAL_HOME, useRehearsalStatus } from './queries';

/** Shown on the dashboard to everybody who may take part, while a rehearsal is running. */
export function RehearsalInvitation() {
  const { t } = useTranslation();
  const { data } = useRehearsalStatus();
  if (!data?.isRunning) return null;

  return (
    <section
      aria-labelledby="rehearsal-invitation"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-warning-surface px-4 py-3 text-warning-text"
    >
      <h2 id="rehearsal-invitation" className="flex items-center gap-3 font-bold">
        <Drama className="size-5 shrink-0" aria-hidden="true" />
        {t('rehearsal.invitation')}
      </h2>
      <a href={REHEARSAL_HOME} className={buttonVariants({ variant: 'outline' })}>
        {t('rehearsal.join')}
      </a>
    </section>
  );
}
