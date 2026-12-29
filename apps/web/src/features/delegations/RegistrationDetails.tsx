import { type DelegationDto, DelegationProblem, DelegationStatus } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { formatDateTime } from '@/lib/dates';

const personLabel = ({ name, section }: { name: string; section: string }) =>
  [name, section].filter(Boolean).join(', ');

/** Who votes, the proof for it, and what still has to happen. */
export function RegistrationDetails({ delegation }: { delegation: DelegationDto }) {
  const { t } = useTranslation();
  const { status, voter, problem, document, delegates, reviewNote } = delegation;
  const { name } = delegation.organisation;
  return (
    <>
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">{t('delegations.voter')}</dt>
          <dd className="font-medium break-words">
            {voter ? personLabel(voter) : t('delegations.nobody')}
          </dd>
        </div>
        {delegates.length > 0 && (
          <div>
            <dt className="text-muted-foreground">{t('delegations.delegates')}</dt>
            {delegates.map((person) => (
              <dd key={person.id} className="break-words">
                {personLabel(person)}
              </dd>
            ))}
          </div>
        )}
        {document && (
          <div>
            <dt className="text-muted-foreground">{t('delegations.letter')}</dt>
            <dd>
              {document.url ? (
                <a
                  href={document.url}
                  className="inline-flex min-h-6 items-center font-semibold break-all text-esn-cyan-text underline underline-offset-4"
                >
                  {document.name}
                </a>
              ) : (
                <span className="break-all">{document.name}</span>
              )}
            </dd>
          </div>
        )}
        {delegation.signedAt && (
          <Proof
            label={t('delegations.signedBy')}
            person={delegation.signedBy}
            time={delegation.signedAt}
          />
        )}
        {delegation.proxyAcceptedAt && (
          <Proof
            label={t('delegations.proxyAcceptedBy')}
            person={delegation.proxyAcceptedBy}
            time={delegation.proxyAcceptedAt}
          />
        )}
      </dl>
      {delegation.isToSign && (
        <Alert variant="info">{t('delegations.signature.toDo', { name })}</Alert>
      )}
      {problem && (
        <Alert variant={problem === DelegationProblem.PROXY_NOT_ANSWERED ? 'info' : 'warning'}>
          {t(`delegations.problems.${problem}`)}
        </Alert>
      )}
      {reviewNote && (
        <Alert
          variant={status === DelegationStatus.RETURNED ? 'warning' : 'info'}
          title={t(
            status === DelegationStatus.RETURNED ? 'delegations.toChange' : 'delegations.remark',
          )}
        >
          <p className="break-words whitespace-pre-wrap">{reviewNote}</p>
        </Alert>
      )}
    </>
  );
}

/** Who signed or accepted something in the app, and when. */
function Proof({
  label,
  person,
  time,
}: {
  label: string;
  person: { name: string; section: string } | null;
  time: string;
}) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      {person && <dd className="break-words">{personLabel(person)}</dd>}
      <dd>{formatDateTime(time)}</dd>
    </div>
  );
}
