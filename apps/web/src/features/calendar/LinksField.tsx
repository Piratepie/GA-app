import {
  type CalendarLinkDto,
  type CalendarLinkType,
  CalendarLinkTypeSchema,
} from '@ga-app/shared';
import { X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useLinkOptions } from './api';

/** Chooses what an entry is about: opportunities, topics, proposals, votes and articles. */
export function LinksField({
  value,
  eventId,
  onChange,
}: {
  value: CalendarLinkDto[];
  eventId: string | null;
  onChange: (links: CalendarLinkDto[]) => void;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const errorMessage = useErrorMessage();
  const isHidden: Record<CalendarLinkType, boolean> = {
    OPPORTUNITY: config.hideOpportunities,
    TOPIC: config.hideQATopics,
    PROPOSAL: config.hideProposals,
    VOTE: config.hideVoting,
    COMMUNICATION: false,
  };
  const types = CalendarLinkTypeSchema.options.filter((type) => !isHidden[type]);
  const [type, setType] = useState<CalendarLinkType>(types[0] ?? 'COMMUNICATION');
  const { data, error } = useLinkOptions(type, eventId);
  const isChosen = (id: string) => value.some((link) => link.type === type && link.id === id);
  const options = data?.filter(({ id }) => !isChosen(id)) ?? [];

  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium">{t('calendar.links.title')}</legend>
      <p className="text-sm text-muted-foreground">{t('calendar.links.hint')}</p>
      {value.length > 0 && (
        <ul className="space-y-1">
          {value.map((link) => {
            const name = link.name ?? t('calendar.links.hidden');
            return (
              <li
                key={`${link.type}:${link.id}`}
                className="flex items-center justify-between gap-2 rounded-md border border-border pl-3 text-sm"
              >
                <span className="min-w-0 break-words">
                  {t(`calendar.links.${link.type}`)}: {name}
                </span>
                <Button
                  size="icon"
                  variant="ghost"
                  className="shrink-0"
                  aria-label={t('calendar.links.remove', { name })}
                  onClick={() => onChange(value.filter((other) => other !== link))}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="entry-link-type" label={t('calendar.links.type')}>
          <Select
            id="entry-link-type"
            value={type}
            onChange={(event) =>
              setType(CalendarLinkTypeSchema.catch('COMMUNICATION').parse(event.target.value))
            }
          >
            {types.map((option) => (
              <option key={option} value={option}>
                {t(`calendar.links.${option}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="entry-link" label={t('calendar.links.item')}>
          <Select
            id="entry-link"
            value=""
            disabled={options.length === 0}
            onChange={(event) => {
              const option = options.find(({ id }) => id === event.target.value);
              if (option) onChange([...value, { type, id: option.id, name: option.name }]);
            }}
          >
            <option value="">
              {t(data && options.length === 0 ? 'calendar.links.none' : 'common.choose')}
            </option>
            {options.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {error && <Alert variant="error">{errorMessage(error)}</Alert>}
    </fieldset>
  );
}
