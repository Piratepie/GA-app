import { type ProposalDto, ProposalReview } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { ErrorAlert } from '@/components/ui/error-alert';
import { LongTextField } from '@/components/ui/fields';
import { useToast } from '@/components/ui/toast';
import { useDeleteProposal, useReviewProposal } from './queries';

/** The team checks what came in before others see it. */
export function ReviewPanel({ proposal }: { proposal: ProposalDto }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { notify } = useToast();
  const review = useReviewProposal(proposal.id);
  const remove = useDeleteProposal(proposal.id);
  const [note, setNote] = useState('');
  const [deleting, setDeleting] = useState(false);

  const send = (decision: 'PUBLISH' | 'RETURN') =>
    review.mutate(
      { decision, note, updatedAt: proposal.updatedAt },
      {
        onSuccess: () =>
          notify(
            t(
              decision === ProposalReview.PUBLISH
                ? 'proposals.review.isPublished'
                : 'proposals.review.isSentBack',
            ),
            'success',
          ),
      },
    );

  return (
    <section aria-labelledby="proposal-review" className="max-w-3xl space-y-4">
      <h2 id="proposal-review" className="text-lg font-semibold">
        {t('proposals.review.title')}
      </h2>
      <LongTextField
        id="review-note"
        label={t('proposals.review.note')}
        hint={t('proposals.review.noteHint')}
        value={note}
        onChange={setNote}
        maxLength={5_000}
      />
      <ErrorAlert error={review.error} />
      <div className="flex flex-wrap gap-2">
        <Button disabled={review.isPending} onClick={() => send('PUBLISH')}>
          {t('proposals.review.publish')}
        </Button>
        <Button
          variant="outline"
          disabled={review.isPending || !note.trim()}
          onClick={() => send('RETURN')}
        >
          {t('proposals.review.sendBack')}
        </Button>
        <Button variant="ghost" onClick={() => setDeleting(true)}>
          {t('common.delete')}
        </Button>
      </div>
      {deleting && (
        <DeleteDialog
          title={t('proposals.review.deleteTitle')}
          description={t('proposals.review.deleteText')}
          onDelete={async () => {
            await remove.mutateAsync(undefined);
            navigate(`/proposals?event=${proposal.event.id}`, { replace: true });
          }}
          onClose={() => setDeleting(false)}
        />
      )}
    </section>
  );
}
