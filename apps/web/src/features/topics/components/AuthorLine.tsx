import { formatUserOrigin, type UserSummaryDto } from '@ga-app/shared';
import { Avatar } from '@/components/ui/avatar';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';

export function AuthorLine({ author, date }: { author: UserSummaryDto; date: string }) {
  const { config } = usePublicConfig();
  const origin = formatUserOrigin(author, config.usersOriginDisplay);
  return (
    <div className="flex items-center gap-2.5 text-sm">
      <Avatar name={author.name} />
      <div className="min-w-0">
        <p className="font-medium text-foreground">{author.name}</p>
        <p className="text-xs text-muted-foreground">
          {origin && `${origin}, `}
          <time dateTime={date}>{formatDateTime(date, config.timezone)}</time>
        </p>
      </div>
    </div>
  );
}
