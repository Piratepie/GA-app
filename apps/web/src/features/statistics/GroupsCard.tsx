import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ShareBar } from './ShareBar';

const SHORT_LIST = 10;

interface Group {
  name: string;
  country?: string;
  accounts: number;
  people: number | null;
}

/** Countries or sections, with the people who used the app and the members with an account. */
export function GroupsCard({
  kind,
  groups,
}: {
  kind: 'country' | 'section';
  groups: readonly Group[];
}) {
  const { t } = useTranslation();
  const [showAll, setShowAll] = useState(false);
  const max = Math.max(0, ...groups.map(({ people }) => people ?? 0));
  const visible = showAll ? groups : groups.slice(0, SHORT_LIST);
  const title = t(kind === 'country' ? 'statistics.countries' : 'statistics.sections');

  return (
    <div className="min-w-0 space-y-2 pt-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      {groups.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('statistics.nothing')}</p>
      ) : (
        <table className="w-full table-fixed text-sm" aria-label={title}>
          <thead className="bg-workspace text-sm text-muted-foreground">
            <tr>
              <th scope="col" className="px-2 py-2 text-left font-semibold">
                {t(`statistics.${kind}`)}
              </th>
              <th scope="col" className="w-20 px-2 py-2 text-right font-semibold wrap-anywhere">
                {t('statistics.readers')}
              </th>
              <th scope="col" className="w-22 px-2 py-2 text-right font-semibold wrap-anywhere">
                {t('statistics.members')}
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map(({ name, country, accounts, people }) => (
              <tr key={`${country ?? ''}/${name}`}>
                <th scope="row" className="px-2 py-2 text-left font-normal break-words">
                  {name || t('statistics.unknown')}
                  {country && (
                    <span className="block text-xs text-muted-foreground">{country}</span>
                  )}
                  {people !== null && <ShareBar value={people} max={max} />}
                </th>
                <td className="px-2 py-2 text-right align-top tabular-nums">
                  {people === null ? (
                    <>
                      <span aria-hidden="true">–</span>
                      <span className="sr-only">{t('statistics.notShown')}</span>
                    </>
                  ) : (
                    people.toLocaleString()
                  )}
                </td>
                <td className="px-2 py-2 text-right align-top tabular-nums">
                  {accounts.toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {groups.length > SHORT_LIST && (
        <Button variant="outline" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
          {showAll
            ? t('statistics.showLess')
            : t('statistics.showAll', { number: groups.length.toLocaleString() })}
        </Button>
      )}
    </div>
  );
}
