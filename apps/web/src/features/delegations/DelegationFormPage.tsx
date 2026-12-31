import {
  type DelegationDto,
  type DelegationListDto,
  DelegationStatus,
  type OrganisationRef,
} from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useSearchParams } from 'react-router';
import { FormPage } from '@/components/layout/FormPage';
import { Alert } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { apiUploadAttachment } from '@/lib/uploads';
import { useDraft } from '@/lib/useDraft';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { isSameVoter, letterPath } from './domain/delegation';
import { LetterField } from './LetterField';
import { useDelegations, useSaveDelegation } from './queries';
import { formOf, RegistrationFields, voterOf, Way } from './RegistrationFields';

export function DelegationFormPage() {
  const errorMessage = useErrorMessage();
  const [params] = useSearchParams();
  const eventId = params.get('event') ?? '';
  const organisationId = params.get('organisation') ?? '';
  const { data, error } = useDelegations(eventId);

  if (error && !data) return <Alert variant="error">{errorMessage(error)}</Alert>;
  if (!data) return <Skeleton className="h-96 w-full" />;
  const organisation = data.organisations.find((entry) => entry.id === organisationId);
  const mayEdit = data.canManage || (data.isOpen && data.ownOrganisation?.id === organisationId);
  if (!data.event || !organisation || !mayEdit) {
    return <Navigate to={`/voting/delegates?event=${eventId}`} replace />;
  }
  return <DelegationForm data={data} eventId={data.event.id} organisation={organisation} />;
}

function DelegationForm({
  data,
  eventId,
  organisation,
}: {
  data: DelegationListDto;
  eventId: string;
  organisation: OrganisationRef;
}) {
  const { t } = useTranslation();
  const returnTo = `/voting/delegates?event=${eventId}`;
  // As it was when the form was opened. The server refuses to save over a later change.
  const [current] = useState(() =>
    data.delegations.find((entry) => entry.organisation.id === organisation.id),
  );
  const saveDelegation = useSaveDelegation(eventId, organisation.id);
  const [form, change] = useDraft(() => formOf(current));
  const { way, delegates, voterId, person } = form;
  const voter = voterOf(form);
  const [file, setFile] = useState<File | null>(null);
  // A letter names who votes, and a signature in the app is for everything on the form.
  const isOfSameVoter = isSameVoter(voter, voterOf(formOf(current)));
  const letter =
    current?.signedAt || !(isOfSameVoter || data.canManage) ? null : (current?.document ?? null);
  const needsProof = !data.canManage;
  const isNextToSign = needsProof && !file && !letter;

  const problem =
    way === Way.Delegate && !voterId
      ? t('delegations.form.needsDelegate')
      : way === Way.Person && !person && t('delegations.form.needsPerson');

  const save = async () => {
    const documentId = file
      ? (await apiUploadAttachment(file, 'PRIVATE_ATTACHMENT')).id
      : (letter?.id ?? null);
    await saveDelegation.mutateAsync({
      delegateIds: delegates.map((delegate) => delegate.id),
      ...voter,
      documentId,
      updatedAt: current?.updatedAt ?? null,
    });
    return returnTo;
  };

  const registration = (
    <RegistrationFields data={data} organisationId={organisation.id} form={form} change={change} />
  );

  const letterField = (
    <LetterField
      path={letterPath(eventId, organisation.id, voter)}
      file={file}
      letter={letter}
      canSign={needsProof && !letter}
      isOutdated={Boolean(current?.document) && !current?.signedAt && !letter}
      onChange={setFile}
    />
  );

  const registrationTab = { id: 'basics', label: t('common.basics'), content: registration };
  const letterTab = { id: 'letter', label: t('delegations.letter'), content: letterField };
  return (
    <FormPage
      title={t('delegations.form.title', { name: organisation.name })}
      intro={data.event?.name}
      back={{ to: returnTo, label: t('delegations.title') }}
      notice={current && <FormNotices current={current} canManage={data.canManage} />}
      problem={problem ? { text: problem, section: 'basics' } : null}
      submitLabel={
        data.canManage
          ? t('common.save')
          : t(isNextToSign ? 'delegations.form.next' : 'delegations.form.send')
      }
      savedMessage={
        data.canManage
          ? t('delegations.form.saved')
          : t(isNextToSign ? 'delegations.form.toSign' : 'delegations.form.sent')
      }
      onSave={save}
      sections={
        // Somebody who has to add the letter or sign sees it at once.
        needsProof
          ? [
              {
                ...registrationTab,
                content: (
                  <>
                    {registration}
                    {letterField}
                  </>
                ),
              },
            ]
          : [registrationTab, letterTab]
      }
    />
  );
}

/** What to know before changing a registration that was sent already. */
function FormNotices({ current, canManage }: { current: DelegationDto; canManage: boolean }) {
  const { t } = useTranslation();
  return (
    <>
      {current.status === DelegationStatus.RETURNED && current.reviewNote && (
        <Alert variant="warning" title={t('delegations.toChange')}>
          <p className="break-words whitespace-pre-wrap">{current.reviewNote}</p>
        </Alert>
      )}
      {current.status === DelegationStatus.CONFIRMED && !canManage && (
        <Alert variant="info">{t('delegations.form.checkedAgain')}</Alert>
      )}
      {current.signedAt && <Alert variant="warning">{t('delegations.form.endsSignature')}</Alert>}
    </>
  );
}
