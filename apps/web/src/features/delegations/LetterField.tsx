import type { DelegationDto } from '@ga-app/shared';
import { Download, Upload, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { FileButton } from '@/components/ui/file-button';
import { apiUrl } from '@/lib/basePath';

/** The template of the letter as a Word file, with what is known about the assembly and the vote filled in. */
export function LetterLink({ path }: { path: string }) {
  const { t } = useTranslation();
  return (
    <a href={apiUrl(path)} download className={buttonVariants({ variant: 'outline' })}>
      <Download className="size-4" aria-hidden="true" />
      {t('delegations.downloadTemplate')}
    </a>
  );
}

/** First download the template, then add it with a signature. */
export function LetterField({
  path,
  file,
  letter,
  canSign,
  isOutdated,
  onChange,
}: {
  /** Of the letter to sign. */
  path: string;
  /** Chosen now, and uploaded when the form is saved. */
  file: File | null;
  /** The one that was uploaded before. */
  letter: DelegationDto['document'];
  /** Signing in the app is the other way to prove it. */
  canSign: boolean;
  /** The uploaded letter names somebody else than who votes now. */
  isOutdated: boolean;
  onChange: (file: File | null) => void;
}) {
  const { t } = useTranslation();
  const name = file?.name ?? letter?.name;
  return (
    <fieldset className="min-w-0 space-y-3">
      <legend className="mb-2 text-sm font-semibold">{t('delegations.letter')}</legend>
      {isOutdated && !file && (
        <Alert variant="warning">{t('delegations.form.outdatedLetter')}</Alert>
      )}
      <ol className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
        <Step
          title={t('delegations.form.downloadStep')}
          text={t('delegations.form.downloadStepText')}
        >
          <LetterLink path={path} />
        </Step>
        <Step title={t('delegations.form.uploadStep')} text={t('delegations.form.uploadStepText')}>
          <FileButton
            variant="outline"
            inputLabel={t('delegations.letter')}
            accept=".pdf,.png,.jpg,.jpeg,.webp"
            onChoose={([chosen]) => onChange(chosen)}
          >
            <Upload className="size-4" aria-hidden="true" />
            {t(name ? 'delegations.form.replaceFile' : 'delegations.form.chooseFile')}
          </FileButton>
          {name && (
            <p className="flex min-h-11 items-center gap-2 text-sm" role="status">
              <span className="min-w-0 font-medium break-all">{name}</span>
              {file && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`${t('delegations.form.remove')}: ${name}`}
                  onClick={() => onChange(null)}
                >
                  <X className="size-4" aria-hidden="true" />
                </Button>
              )}
            </p>
          )}
        </Step>
      </ol>
      {canSign && !file && (
        <p className="text-sm text-muted-foreground">{t('delegations.form.orSign')}</p>
      )}
    </fieldset>
  );
}

function Step({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <li className="min-w-0 space-y-2">
      <p className="text-sm font-medium">{title}</p>
      <p className="text-sm text-muted-foreground">{text}</p>
      {children}
    </li>
  );
}
