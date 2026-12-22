import type { QuorumDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';

type Count = Omit<QuorumDto, 'seatsNotOnRollCall' | 'rollCallName'> &
  Partial<Pick<QuorumDto, 'seatsNotOnRollCall' | 'rollCallName'>>;

const percent = (part: number, total: number) =>
  total === 0 ? 0 : Math.round((part * 10_000) / total) / 100;

/** Whether enough seats are present, with the numbers the rule looks at. */
export function QuorumNotice({ quorum }: { quorum: Count }) {
  const { t } = useTranslation();
  if (quorum.rule === 'NONE') return <Alert variant="info">{t('voting.quorum.notNeeded')}</Alert>;

  const countsVotes = quorum.rule === 'HALF_OF_VOTES';
  const present = countsVotes ? quorum.presentWeight : quorum.presentSeats;
  const total = countsVotes ? quorum.totalWeight : quorum.totalSeats;
  return (
    <Alert variant={quorum.isMet ? 'success' : 'error'}>
      <p className="font-semibold">
        {t(quorum.isMet ? 'voting.quorum.met' : 'voting.quorum.notMet')}
      </p>
      <p>
        {t(countsVotes ? 'voting.quorum.votes' : 'voting.quorum.seats', {
          present: present.toLocaleString(),
          total: total.toLocaleString(),
          percent: percent(present, total),
        })}{' '}
        {t(`voting.quorum.needed.${quorum.rule}`)}
      </p>
      {quorum.rollCallName && <p>{t('voting.quorum.source', { name: quorum.rollCallName })}</p>}
      {Boolean(quorum.seatsNotOnRollCall) && (
        <p>{t('voting.quorum.notOnRollCall', { count: quorum.seatsNotOnRollCall })}</p>
      )}
    </Alert>
  );
}
