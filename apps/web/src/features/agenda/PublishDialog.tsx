import { type AgendaDto, AgendaStage } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { choiceClass } from '@/components/ui/choice';
import { SwitchField } from '@/components/ui/fields';
import { FormDialog } from '@/components/ui/form-dialog';
import { proceduralQuestions } from './domain/questions';
import { useAmendments, useChangeAgenda } from './queries';

/** Shows the agenda to everybody and keeps a copy of it: which one it is, and who hears about it. */
export function PublishDialog({
  agenda,
  eventId,
  hasChanges,
  onClose,
}: {
  agenda: AgendaDto;
  eventId: string;
  /** Something is different from what was published last. */
  hasChanges: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const change = useChangeAgenda(eventId);
  const last = agenda.publication?.stage;
  const next = agenda.nextPublication;
  const [stage, setStage] = useState<AgendaStage>(next?.stage ?? last ?? AgendaStage.FINAL);
  // To show again what everybody already got is no news.
  const isNews = !last || hasChanges || stage !== last;
  const [chosenNotify, setNotify] = useState<boolean>();
  const notify = chosenNotify ?? isNews;
  const { data } = useAmendments(eventId, true);
  const unanswered = data
    ? proceduralQuestions(data).filter(({ state }) => state === 'SUBMITTED').length
    : 0;
  // The settings can leave out the provisional one, and it never comes after the final one.
  const hasChoice =
    last === AgendaStage.PROVISIONAL ||
    next?.stage === AgendaStage.PROVISIONAL ||
    next?.isProvisionalMissed === true;

  return (
    <FormDialog
      title={t('agenda.publish.title')}
      description={t('agenda.publish.intro')}
      submitLabel={t('agenda.publish.submit')}
      onSubmit={() => change.mutateAsync({ action: 'publish', input: { stage, notify } })}
      onClose={onClose}
    >
      {hasChoice && (
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">{t('agenda.publish.which')}</legend>
          {[AgendaStage.PROVISIONAL, AgendaStage.FINAL].map((option) => (
            <label key={option} className={choiceClass}>
              <input
                type="radio"
                name="agenda-stage"
                className="h-4 w-4 shrink-0"
                value={option}
                checked={stage === option}
                onChange={() => setStage(option)}
              />
              <span>
                {t(`agenda.publications.stages.${option}`)}
                <span className="block text-sm font-normal text-muted-foreground">
                  {t(`agenda.publish.hints.${option}`)}
                </span>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      <SwitchField
        id="agenda-notify"
        label={t('agenda.publish.notify')}
        checked={notify}
        onCheckedChange={setNotify}
      />
      {stage === AgendaStage.FINAL && unanswered > 0 && (
        <Alert variant="warning">{t('agenda.amendments.unanswered', { count: unanswered })}</Alert>
      )}
    </FormDialog>
  );
}
