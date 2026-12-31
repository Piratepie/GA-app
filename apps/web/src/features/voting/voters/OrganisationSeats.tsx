import type { SeatListDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ErrorAlert } from '@/components/ui/error-alert';
import { useToast } from '@/components/ui/toast';
import { useFillFromOrganisations } from '../queries';

/** Gives every National Organisation its seat and weight, or updates them. */
export function OrganisationSeats({ list }: { list: SeatListDto }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const fill = useFillFromOrganisations(list.id);
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{t('voting.voters.fillHint')}</p>
      <Button
        variant={list.seats.length > 0 ? 'outline' : 'default'}
        disabled={fill.isPending}
        onClick={() =>
          fill.mutate(undefined, {
            onSuccess: ({ seats }) =>
              notify(t('voting.voters.saved', { count: seats.length }), 'success'),
          })
        }
      >
        {t('voting.voters.fill')}
      </Button>
      <ErrorAlert error={fill.error} />
    </div>
  );
}
