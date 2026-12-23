import { Drama } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { buttonVariants } from '@/components/ui/button';
import { REHEARSAL_HOME, useRehearsalStatus } from './api';

/** Shown on the dashboard to everybody who may take part, while a rehearsal is running. */
export function RehearsalInvitation() {
  const { t } = useTranslation();
  const { data } = useRehearsalStatus();
  if (!data?.isRunning) return null;

  return (
    <section
      aria-labelledby="rehearsal-invitation"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-esn-orange bg-background p-4"
    >
      <h2 id="rehearsal-invitation" className="flex items-center gap-2 font-semibold">
        <Drama className="h-5 w-5 shrink-0 text-esn-orange-text" aria-hidden="true" />
        {t('rehearsal.invitation')}
      </h2>
      <a href={REHEARSAL_HOME} className={buttonVariants({ variant: 'outline' })}>
        {t('rehearsal.join')}
      </a>
    </section>
  );
}
