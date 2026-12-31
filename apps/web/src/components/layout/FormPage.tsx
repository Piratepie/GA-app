import { type FormEvent, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { type FormSection, FormTabs } from '@/components/ui/form-tabs';
import { useToast } from '@/components/ui/toast';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useUnsavedGuard } from '@/lib/useUnsavedGuard';
import { EditorActions, EditorCancel, useEditorNavigate } from './editor-route';
import { PageHeader } from './PageHeader';

/**
 * A page, or a dialog above one, to add or change something. It keeps unsaved work, saves once,
 * shows what went wrong above the buttons and goes on to the address that `onSave` returns. A new
 * form only says which fields it has, divided over a few `sections`.
 */
export function FormPage({
  title,
  back,
  intro,
  notice,
  sections,
  problem,
  submitLabel,
  savedMessage,
  onSave,
}: {
  title: string;
  /** Where the form was opened, and where Cancel goes. */
  back: { to: string; label: string };
  intro?: ReactNode;
  /** Above the fields, such as what somebody asked to change. */
  notice?: ReactNode;
  sections: readonly [FormSection, ...FormSection[]];
  /** What the browser can't check itself. It is shown after somebody tries to save. */
  problem?: { text: string; section: string } | false | null;
  submitLabel: string;
  savedMessage?: string;
  onSave: (data: FormData) => Promise<string>;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const navigate = useEditorNavigate();
  const { markChanged, markSaved } = useUnsavedGuard();
  const [section, setSection] = useState(sections[0].id);
  const [hasTried, setHasTried] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shownProblem = hasTried && problem ? problem.text : error;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setHasTried(true);
    setError(null);
    if (problem) return setSection(problem.section);
    setIsSaving(true);
    try {
      const next = await onSave(new FormData(event.currentTarget));
      markSaved();
      if (savedMessage) notify(savedMessage, 'success');
      navigate(next, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setIsSaving(false);
    }
  };

  return (
    <form
      className="max-w-4xl space-y-4"
      onInput={markChanged}
      onSubmit={(event) => void submit(event)}
    >
      <PageHeader title={title} back={back} intro={intro} />
      <div className="space-y-4">
        {notice}
        <FormTabs sections={sections} value={section} onValueChange={setSection} />
        {shownProblem && <Alert variant="error">{shownProblem}</Alert>}
        <EditorActions>
          <EditorCancel to={back.to} className={buttonVariants({ variant: 'outline' })}>
            {t('common.cancel')}
          </EditorCancel>
          <Button type="submit" disabled={isSaving}>
            {submitLabel}
          </Button>
        </EditorActions>
      </div>
    </form>
  );
}
