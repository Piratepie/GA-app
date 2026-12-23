import type { TopicSubjectDto } from '@ga-app/shared';
import { formatUserOrigin } from '@ga-app/shared';
import { Avatar } from '@/components/ui/avatar';
import { usePublicConfig } from '@/lib/PublicConfigContext';

/** The people, sections or countries a topic is about. */
export function Subjects({ subjects }: { subjects: TopicSubjectDto[] }) {
  const { config } = usePublicConfig();
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2">
      {subjects.map((subject, index) => {
        const origin = formatUserOrigin(subject, config.usersOriginDisplay);
        return (
          <li
            key={`${subject.userId ?? subject.name}-${index}`}
            className="flex items-center gap-2 text-sm"
          >
            <Avatar name={subject.name} className="h-8 w-8" />
            <span>
              <span className="font-medium text-foreground">{subject.name}</span>
              {subject.type === 'USER' && origin && (
                <span className="block text-xs text-muted-foreground">{origin}</span>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
