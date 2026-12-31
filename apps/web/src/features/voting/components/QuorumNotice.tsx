import { type QuorumDto, QuorumRule } from '@ga-app/shared';
import { Check, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Note } from '@/components/ui/note';
import { cn } from '@/lib/cn';

type Count = Omit<QuorumDto, 'seatsNotOnRollCall' | 'rollCallName' | 'rollCallId'> &
  Partial<Pick<QuorumDto, 'seatsNotOnRollCall' | 'rollCallName'>>;

const percent = (part: number, total: number) =>
  total === 0 ? 0 : Math.round((part * 10_000) / total) / 100;

/** Whether enough seats are present, with the numbers the rule looks at. */
export function QuorumNotice({ quorum }: { quorum: Count }) {
  const { t } = useTranslation();
  const Icon = quorum.isMet ? Check : X;
  if (quorum.rule === QuorumRule.NONE) return <Note>{t('voting.quorum.notNeeded')}</Note>;

  const countsVotes = quorum.rule === QuorumRule.HALF_OF_VOTES;
  const present = countsVotes ? quorum.presentWeight : quorum.presentSeats;
  const total = countsVotes ? quorum.totalWeight : quorum.totalSeats;
  return (
    <div role={quorum.isMet ? 'status' : 'alert'} className="flex items-start gap-5">
      <Icon
        className={cn('size-5 shrink-0', quorum.isMet ? 'text-success' : 'text-danger')}
        aria-hidden="true"
      />
      <div className="min-w-0 space-y-0.5 text-sm text-muted-foreground">
        <p className="text-base text-foreground">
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
      </div>
    </div>
  );
}
