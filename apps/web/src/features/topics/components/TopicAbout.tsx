import type { TopicDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { AttachmentList } from '@/components/attachments/AttachmentList';
import { Section } from '@/components/layout/Section';
import { RichText } from '@/components/ui/rich-text';
import { LinkedDates } from '@/features/calendar';
import { useRelatedTopics } from '../queries';

/** What a topic is about: its text and its files. The people are at the top of the page. */
export function TopicAbout({ topic }: { topic: TopicDto }) {
  const { t } = useTranslation();
  return (
    // The files stand beside the text, above the second column of the messages.
    <div className="grid gap-x-12 gap-y-5 empty:hidden lg:grid-cols-2">
      {topic.content && (
        <Section title={t('common.description')}>
          <RichText html={topic.content} />
        </Section>
      )}
      {topic.attachments.length > 0 && (
        <Section title={t('attachments.title')}>
          <AttachmentList attachments={topic.attachments} />
        </Section>
      )}
    </div>
  );
}

/** Where to go from a topic, after its questions. Nothing at all when nothing is linked. */
export function TopicLinks({ topic }: { topic: TopicDto }) {
  const { t } = useTranslation();
  const related = useRelatedTopics(topic.id).data?.related ?? [];
  return (
    <>
      {related.length > 0 && (
        <Section title={t('topics.related.title')}>
          <ul>
            {related.map(({ id, name }) => (
              <li key={id}>
                <Link
                  to={`/topics/${id}`}
                  className="flex min-h-11 items-center text-sm font-medium wrap-anywhere text-esn-cyan-text underline-offset-4 hover:underline sm:pointer-fine:min-h-9"
                >
                  {name}
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <LinkedDates type="TOPIC" id={topic.id} name={topic.name} isReadOnly />
    </>
  );
}
