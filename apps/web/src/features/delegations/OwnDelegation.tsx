import type { DelegationDto, DelegationListDto, OrganisationRef } from '@ga-app/shared';
import { Flag, Pencil, Upload, UserPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EditorLink } from '@/components/layout/editor-route';
import { PagePart } from '@/components/layout/PagePart';
import { buttonVariants } from '@/components/ui/button';
import { DelegationBadges } from './DelegationCells';
import { DelegationSteps } from './DelegationSteps';
import { formPath, letterPath } from './domain/delegation';
import { LetterLink } from './LetterField';
import { Representatives } from './RegistrationFacts';
import { formOf, voterOf } from './RegistrationFields';
import { SignButton } from './SignButton';

/** The vote of somebody's own organisation: how far it is, and beside it what they can do now. */
export function OwnDelegation({
  data,
  eventId,
  organisation,
  delegation,
}: {
  data: DelegationListDto;
  eventId: string;
  organisation: OrganisationRef;
  delegation: DelegationDto | undefined;
}) {
  const { t } = useTranslation();
  const { name } = organisation;
  const path = formPath(eventId, organisation.id);
  const template = !delegation?.document && (
    <LetterLink path={letterPath(eventId, organisation.id, voterOf(formOf(delegation)))} />
  );

  if (!delegation) {
    return (
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold wrap-anywhere">
            {t('delegations.notRegistered', { name })}
          </h2>
          {data.isOpen && (
            <p className="max-w-prose text-sm text-muted-foreground">
              {t('delegations.registerHint')}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {data.isOpen && (
            <EditorLink to={path} className={buttonVariants()}>
              {t('delegations.register')}
              <UserPlus className="size-4" aria-hidden="true" />
            </EditorLink>
          )}
          {template}
        </div>
      </section>
    );
  }

  const { statement } = delegation;
  const hasActions = delegation.canEdit || statement !== null;
  return (
    <PagePart isLined icon={Flag} title={name} extra={<DelegationBadges delegation={delegation} />}>
      <DelegationSteps delegation={delegation} />
      <Representatives delegation={delegation} />
      {hasActions && (
        <div className="flex flex-wrap gap-2">
          {statement && (
            <>
              <SignButton delegation={delegation} statement={statement} />
              <EditorLink to={path} className={buttonVariants({ variant: 'outline' })}>
                <Upload className="size-4" aria-hidden="true" />
                {t('delegations.form.uploadLetter')}
              </EditorLink>
            </>
          )}
          {template}
          {delegation.canEdit && (
            <EditorLink
              to={path}
              aria-label={`${t('common.edit')}: ${name}`}
              className={buttonVariants({ variant: 'outline' })}
            >
              <Pencil className="size-4" aria-hidden="true" />
              {t('common.edit')}
            </EditorLink>
          )}
        </div>
      )}
    </PagePart>
  );
}
