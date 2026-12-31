import type { UsefulLinkDto } from '@ga-app/shared';
import {
  AtSign,
  BookOpen,
  CirclePlay,
  ClipboardList,
  FileText,
  FolderOpen,
  Globe,
  type LucideIcon,
  MapPin,
  MessagesSquare,
  Plus,
  Video,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Page } from '@/components/layout/Page';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { EventField } from '@/components/publish/fields';
import { Button } from '@/components/ui/button';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { Directory, DirectoryEntry } from '@/components/ui/directory';
import { EmptyState } from '@/components/ui/empty-state';
import { TextField } from '@/components/ui/fields';
import { FormDialog } from '@/components/ui/form-dialog';
import { IconTile, type Tone } from '@/components/ui/icon-tile';
import { NotLoaded } from '@/components/ui/not-loaded';
import { SortActions } from '@/components/ui/sort-actions';
import { useAuth } from '@/lib/AuthContext';
import { type LinkKind, linkKind } from './domain/linkKind';
import { useDeleteLink, useSaveLink, useSwapLink, useUsefulLinks } from './queries';

export function UsefulLinksPage() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const canManage = can('dashboard.manage');
  const { data, error } = useUsefulLinks();
  const remove = useDeleteLink();
  const [form, setForm] = useState<UsefulLinkDto | 'new' | null>(null);
  const [deleting, setDeleting] = useState<UsefulLinkDto | null>(null);
  const links = data?.links ?? [];

  return (
    <Page isOverview>
      <PageHeader
        title={t('dashboard.links.title')}
        actions={
          canManage && (
            <Button onClick={() => setForm('new')}>
              <Plus className="size-4" aria-hidden="true" />
              {t('dashboard.links.new')}
            </Button>
          )
        }
      />
      {!data && <NotLoaded error={error} className="h-24" />}
      {data && links.length === 0 && <EmptyState>{t('dashboard.links.empty')}</EmptyState>}
      {groupByEvent(links).map(({ eventName, links: group }) => {
        const directory = (
          <Directory items={group}>
            {(link, index) => (
              <DirectoryEntry
                title={link.name}
                leading={<IconTile {...KINDS[linkKind(link.url)]} />}
                url={link.url}
                headingLevel={3}
                actions={
                  canManage && (
                    <LinkActions
                      link={link}
                      previousId={group[index - 1]?.id}
                      nextId={group[index + 1]?.id}
                      onEdit={() => setForm(link)}
                      onDelete={() => setDeleting(link)}
                    />
                  )
                }
              >
                {t(`dashboard.links.kinds.${linkKind(link.url)}`)} · {hostOf(link.url)}
              </DirectoryEntry>
            )}
          </Directory>
        );
        return (
          <Section key={eventName} title={eventName || t('dashboard.links.general')}>
            {directory}
          </Section>
        );
      })}
      {form && (
        <LinkDialog {...(form === 'new' ? {} : { link: form })} onClose={() => setForm(null)} />
      )}
      {deleting && (
        <DeleteDialog
          title={t('dashboard.deleteTitle', { name: deleting.name })}
          description={t('dashboard.deleteText')}
          onClose={() => setDeleting(null)}
          onDelete={() => remove.mutateAsync(deleting.id)}
        />
      )}
    </Page>
  );
}

const KINDS = {
  form: { icon: ClipboardList, tone: 'pink' },
  document: { icon: FileText, tone: 'blue' },
  folder: { icon: FolderOpen, tone: 'orange' },
  meeting: { icon: Video, tone: 'green' },
  video: { icon: CirclePlay, tone: 'pink' },
  chat: { icon: MessagesSquare, tone: 'green' },
  social: { icon: AtSign, tone: 'pink' },
  map: { icon: MapPin, tone: 'orange' },
  wiki: { icon: BookOpen, tone: 'blue' },
  website: { icon: Globe, tone: 'cyan' },
} as const satisfies Record<LinkKind, { icon: LucideIcon; tone: Tone }>;

const hostOf = (url: string) => new URL(url).host.replace(/^www\./, '');

/** What is always useful comes first, then the links of each event under its name. */
function groupByEvent(links: readonly UsefulLinkDto[]) {
  const names = [...new Set(links.map(({ eventName }) => eventName ?? ''))].sort(
    (a, b) => Number(a !== '') - Number(b !== ''),
  );
  return names.map((eventName) => ({
    eventName,
    links: links.filter((link) => (link.eventName ?? '') === eventName),
  }));
}

function LinkActions({
  link,
  previousId,
  nextId,
  onEdit,
  onDelete,
}: {
  link: UsefulLinkDto;
  previousId: string | undefined;
  nextId: string | undefined;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <SortActions
      name={link.name}
      previousId={previousId}
      nextId={nextId}
      swap={useSwapLink(link.id)}
      edit={{ onSelect: onEdit }}
      onDelete={onDelete}
    />
  );
}

function LinkDialog({ link, onClose }: { link?: UsefulLinkDto; onClose: () => void }) {
  const { t } = useTranslation();
  const save = useSaveLink(link?.id);
  const [name, setName] = useState(link?.name ?? '');
  const [url, setUrl] = useState(link?.url ?? 'https://');
  const [eventId, setEventId] = useState(link?.eventId ?? null);

  const submit = () => save.mutateAsync({ name, url, eventId });

  return (
    <FormDialog
      title={t(link ? 'dashboard.links.edit' : 'dashboard.links.new')}
      submitLabel={t(link ? 'common.save' : 'common.create')}
      onSubmit={submit}
      onClose={onClose}
    >
      <TextField
        id="link-name"
        label={t('dashboard.name')}
        value={name}
        onChange={setName}
        required
        maxLength={200}
      />
      <TextField
        id="link-url"
        label={t('dashboard.links.url')}
        type="url"
        pattern="https?://.+"
        value={url}
        onChange={setUrl}
        required
      />
      <EventField id="link-event" value={eventId} current={link} onChange={setEventId} />
    </FormDialog>
  );
}
