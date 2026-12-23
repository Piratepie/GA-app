import type { ProposalDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useDeleteProposal, useReviewProposal } from './api';

/** The team checks what came in before others see it. */
export function ReviewPanel({ proposal }: { proposal: ProposalDto }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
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
              decision === 'PUBLISH'
                ? 'proposals.review.isPublished'
                : 'proposals.review.isSentBack',
            ),
            'success',
          ),
      },
    );

  return (
    <Card className="space-y-4 border-2 border-primary p-5">
      <h2 className="text-lg font-semibold">{t('proposals.review.title')}</h2>
      <Field
        id="review-note"
        label={t('proposals.review.note')}
        hint={t('proposals.review.noteHint')}
      >
        <Textarea
          id="review-note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={5_000}
        />
      </Field>
      {review.error && <Alert variant="error">{errorMessage(review.error)}</Alert>}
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
      <ConfirmDialog
        open={deleting}
        title={t('proposals.review.deleteTitle')}
        description={t('proposals.review.deleteText')}
        confirmLabel={t('common.delete')}
        destructive
        onConfirm={async () => {
          await remove.mutateAsync(undefined);
          navigate(`/proposals?event=${proposal.event.id}`, { replace: true });
        }}
        onClose={() => setDeleting(false)}
      />
    </Card>
  );
}
