import type { AgendaDto } from '@ga-app/shared';
import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Segments } from '@/components/ui/segments';
import { Select } from '@/components/ui/select';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { ChangeList } from './ChangeList';
import { ComparedItems } from './ComparedItems';
import { useAgendaChanges, useChangeAgenda } from './queries';
import { type AgendaVersion, agendaVersions } from './versions';

/** Every version beside each other: the chosen one with its changes marked, and the list of all. */
export function AgendaHistory({ agenda, eventId }: { agenda: AgendaDto; eventId: string }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { data, error } = useAgendaChanges(eventId);
  const change = useChangeAgenda(eventId);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [showsWhole, setShowsWhole] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const isWide = useMediaQuery('(min-width: 64rem)');

  const versions = data ? agendaVersions(data) : [];
  const shown = versions.find(({ id }) => id === chosenId) ?? versions[0];
  const timeOf = ({ time }: AgendaVersion) =>
    time ? formatDateTime(time, config.timezone) : t('agenda.history.now');

  return (
    <>
      <PageHeader
        title={t('agenda.history.title')}
        back={{ to: `/agenda?event=${eventId}`, label: t('agenda.title') }}
        intro={agenda.event?.name}
        actions={
          agenda.canManage &&
          shown?.canRestore && (
            <Button onClick={() => setIsRestoring(true)}>{t('agenda.history.restore')}</Button>
          )
        }
      />
      {!data && <NotLoaded error={error} />}
      {data && !shown && <EmptyState>{t('agenda.changes.empty')}</EmptyState>}
      {shown && (
        <div className="space-y-4 lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-x-10 lg:space-y-0">
          {!isWide && (
            <Select
              aria-label={t('agenda.history.versions')}
              value={shown.id}
              onChange={(event) => setChosenId(event.target.value)}
            >
              {versions.map((version) => (
                <option key={version.id} value={version.id}>
                  {[timeOf(version), nameOf(version, t)].filter(Boolean).join(' · ')}
                </option>
              ))}
            </Select>
          )}
          <section aria-label={t('agenda.history.shown')} className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="space-y-0.5">
                <h2 className="text-lg leading-snug font-semibold">{timeOf(shown)}</h2>
                <p className="text-sm text-muted-foreground">
                  {[nameOf(shown, t), countOf(shown, t)].filter(Boolean).join(' · ')}
                </p>
                {shown.reason && (
                  <p className="max-w-prose break-words whitespace-pre-wrap">{shown.reason}</p>
                )}
              </div>
              {shown.before && (
                <Segments
                  label={t('agenda.history.show')}
                  value={showsWhole ? 'whole' : 'changes'}
                  options={[
                    { id: 'changes', label: t('agenda.history.onlyChanges') },
                    { id: 'whole', label: t('agenda.history.whole') },
                  ]}
                  onChange={(id) => setShowsWhole(id === 'whole')}
                />
              )}
            </div>
            {showsWhole || !shown.before ? (
              <ComparedItems before={shown.before} items={shown.items} />
            ) : (
              <ChangeList before={shown.before} items={shown.items} />
            )}
          </section>
          {isWide && (
            <nav aria-label={t('agenda.history.versions')}>
              <ul className="space-y-0.5">
                {versions.map((version) => (
                  <li key={version.id}>
                    <button
                      type="button"
                      aria-current={version === shown ? 'true' : undefined}
                      onClick={() => setChosenId(version.id)}
                      className={cn(
                        'w-full cursor-pointer rounded-control px-3 py-2 text-start transition-colors',
                        version === shown ? 'bg-accent-surface' : 'hover:bg-workspace',
                      )}
                    >
                      <span className="block text-sm font-semibold tabular-nums">
                        {timeOf(version)}
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                        {version.kind === 'PROVISIONAL' || version.kind === 'FINAL' ? (
                          <Badge variant={version.kind === 'FINAL' ? 'success' : 'default'}>
                            {nameOf(version, t)}
                          </Badge>
                        ) : (
                          nameOf(version, t)
                        )}
                        <span>{countOf(version, t)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>
      )}
      {shown && (
        <ConfirmDialog
          open={isRestoring}
          title={t('agenda.history.restoreTitle', { time: timeOf(shown) })}
          description={t('agenda.history.restoreText')}
          confirmLabel={t('agenda.history.restore')}
          onConfirm={async () => {
            await change.mutateAsync({ action: 'restore', id: shown.id });
            setChosenId(null);
          }}
          onClose={() => setIsRestoring(false)}
        />
      )}
    </>
  );
}

/** Who made it, or what it was for. */
function nameOf({ kind, editor }: AgendaVersion, t: TFunction): string {
  switch (kind) {
    case 'NOW':
      return t('agenda.history.sincePublished');
    case 'ADOPTED':
      return t('agenda.history.adopted');
    case 'EDITED':
      return editor ?? '';
    case 'PROVISIONAL':
    case 'FINAL':
      return t(`agenda.publications.stages.${kind}`);
  }
}

const countOf = ({ before, numOfChanges }: AgendaVersion, t: TFunction): string =>
  before ? t('agenda.history.count', { count: numOfChanges }) : t('agenda.history.first');
