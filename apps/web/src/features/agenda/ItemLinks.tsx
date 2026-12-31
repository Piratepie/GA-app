import type { AgendaItemDto } from '@ga-app/shared';
import {
  ChevronRight,
  FileText,
  type LucideIcon,
  MessageSquareText,
  Paperclip,
  Vote,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { usePublicConfig } from '@/lib/PublicConfigContext';

interface ItemLink {
  to: string;
  icon: LucideIcon;
  label: string;
  fullLabel: string;
}

/** The topic, the proposal and the vote of an item, as far as the reader may see them. */
export function useItemLinks(): (item: AgendaItemDto) => ItemLink[] {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  return ({ topic, proposal, votingSession: vote }) => [
    ...(!config.hideQATopics && topic?.name
      ? [
          {
            to: `/topics/${topic.id}`,
            icon: MessageSquareText,
            label: t('agenda.topic'),
            fullLabel: t('agenda.toTopic', { name: topic.name }),
          },
        ]
      : []),
    ...(!config.hideProposals && proposal?.name
      ? [
          {
            to: `/proposals/${proposal.id}`,
            icon: FileText,
            label: t('agenda.itemProposal'),
            fullLabel: t('agenda.toProposal', { name: proposal.name }),
          },
        ]
      : []),
    ...(!config.hideVoting && vote?.name
      ? [
          {
            to: `/voting/${vote.id}`,
            icon: Vote,
            label: t('agenda.itemVote'),
            fullLabel: t('agenda.toVote', { name: vote.name }),
          },
        ]
      : []),
  ];
}

/** With their full names, for the details of an item. */
export function ItemLinks({ links }: { links: readonly ItemLink[] }) {
  return (
    <ul>
      {links.map(({ to, icon: Icon, fullLabel }) => (
        <li key={to}>
          <Link
            to={to}
            className="flex min-h-11 items-center gap-2.5 text-sm font-semibold wrap-anywhere text-esn-cyan-text underline-offset-4 hover:underline"
          >
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            {fullLabel}
            <ChevronRight
              className="ms-auto size-4 shrink-0 text-muted-foreground rtl:rotate-180"
              aria-hidden="true"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** What there is to do or read for an item, one tap away from the programme. */
export function ItemShortcuts({
  item,
  detailsTo,
}: {
  item: AgendaItemDto;
  /** Opens the explanation, with the links to documents. */
  detailsTo: string;
}) {
  const { t } = useTranslation();
  const links = useItemLinks()(item);
  // On a phone only the picture, because the title needs the room.
  const className = buttonVariants({
    variant: 'outline',
    size: 'sm',
    className: 'max-md:min-w-11',
  });
  if (links.length === 0 && !item.hasContext) return null;
  return (
    // Above the link of the row, which covers all of it.
    <div className="relative z-10 flex flex-wrap justify-end gap-1.5">
      {links.map(({ to, icon: Icon, label, fullLabel }) => (
        <Link key={to} to={to} aria-label={fullLabel} title={fullLabel} className={className}>
          <Icon className="size-3.5" aria-hidden="true" />
          <span className="max-md:sr-only">{label}</span>
        </Link>
      ))}
      {item.hasContext && (
        <Link
          to={detailsTo}
          state={{ fromProgramme: true }}
          preventScrollReset
          aria-haspopup="dialog"
          aria-label={t('agenda.materialsOf', { title: item.title })}
          className={className}
        >
          <Paperclip className="size-3.5" aria-hidden="true" />
          <span className="max-md:sr-only">{t('agenda.materials')}</span>
        </Link>
      )}
    </div>
  );
}
