import type { AgendaDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Section } from '@/components/layout/Section';
import { buttonVariants } from '@/components/ui/button';
import { Steps } from '@/components/ui/steps';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { programmePosition } from './domain/position';
import { useAgenda } from './queries';

const SHOWN = 5;

/** The part of the programme around the current item, for the home page. */
export function Programme() {
  const { config } = usePublicConfig();
  return config.hideAgenda ? null : <CurrentProgramme />;
}

function CurrentProgramme() {
  const { data: agenda } = useAgenda('');
  return agenda ? <ProgrammeSteps agenda={agenda} /> : null;
}

/** Where the assembly is in its programme, and the way to all of it. */
export function ProgrammeSteps({ agenda }: { agenda: AgendaDto }) {
  const { t } = useTranslation();
  const { items, currentItemId } = agenda;
  if (items.length === 0) return null;
  const { current, next } = programmePosition(agenda);
  const at = items.findIndex((item) => item === (current ?? next));
  // The one before it as well, so that people recognise where they are
  const start = Math.max(0, Math.min(at - 1, items.length - SHOWN));
  return (
    <Section
      title={t('agenda.programme')}
      actions={
        <Link to="/agenda" className={buttonVariants({ variant: 'link' })}>
          {t('dashboard.fullProgramme')}
        </Link>
      }
    >
      <Steps
        steps={items.slice(start, start + SHOWN)}
        currentId={currentItemId}
        start={start + 1}
        className="max-sm:[&>li:nth-child(n+4)]:hidden"
      />
    </Section>
  );
}
