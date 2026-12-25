import { formatUserOrigin, type UserSummaryDto } from '@ga-app/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { apiGet } from '@/lib/api';
import { useDebounced } from '@/lib/useDebounced';

/** Finds one member. Typing again takes back the choice: `onSelect` is then called with null. */
export function PersonSearch({
  id,
  label,
  hint,
  path,
  selected,
  onSelect,
}: {
  id: string;
  label: string;
  hint?: string;
  /** Answers `?search=` with members. Which one depends on what the user may do. */
  path: '/users' | '/delegations/people';
  selected: UserSummaryDto | null;
  onSelect: (member: UserSummaryDto | null) => void;
}) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const term = useDebounced(search.trim());
  const results = useQuery({
    queryKey: ['people', path, term],
    queryFn: () =>
      apiGet<{ users: UserSummaryDto[] }>(`${path}?${new URLSearchParams({ search: term })}`),
    enabled: term.length >= 2,
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <Field id={id} label={label} {...(hint ? { hint } : {})}>
        <Input
          id={id}
          type="search"
          value={search}
          onKeyDown={(event) => {
            // Otherwise Enter would send the form around it before somebody is chosen.
            if (event.key === 'Enter' && !selected) event.preventDefault();
          }}
          onChange={(event) => {
            setSearch(event.target.value);
            onSelect(null);
          }}
        />
      </Field>
      {!selected && term.length >= 2 && results.data && (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {results.data.users.length === 0 && (
            <li className="p-3 text-sm text-muted-foreground">{t('common.noResults')}</li>
          )}
          {results.data.users.map((found) => (
            <li key={found.id}>
              <button
                type="button"
                className="flex min-h-11 w-full cursor-pointer flex-wrap items-center gap-x-2 px-3 text-left text-sm hover:bg-surface"
                onClick={() => onSelect(found)}
              >
                <span className="font-medium">{found.name}</span>
                <span className="text-muted-foreground">
                  {[found.id, formatUserOrigin(found, 'both')].filter(Boolean).join(', ')}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
