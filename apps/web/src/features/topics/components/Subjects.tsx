import { formatUserOrigin, SubjectType, type TopicSubjectDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/avatar';
import { usePublicConfig } from '@/lib/PublicConfigContext';

/** The people, sections or countries that answer in a topic. */
export function Subjects({ subjects }: { subjects: TopicSubjectDto[] }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 pt-1">
      <span className="text-sm text-muted-foreground">{t('topics.form.subjects')}</span>
      <ul className="flex min-w-0 flex-wrap gap-x-6 gap-y-2">
        {subjects.map((subject, index) => {
          const origin = formatUserOrigin(subject, config.usersOriginDisplay);
          return (
            <li
              key={`${subject.userId ?? subject.name}-${index}`}
              className="flex min-w-0 items-center gap-2.5"
            >
              <Avatar name={subject.name} />
              <span className="min-w-0 text-sm wrap-anywhere">
                <span className="font-semibold">{subject.name}</span>
                {subject.type === SubjectType.USER && origin && (
                  <span className="text-muted-foreground">, {origin}</span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
