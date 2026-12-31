import type { CreateTopicPayload, TopicDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { AttachmentsEditor } from '@/components/attachments/AttachmentsEditor';
import { FormPage } from '@/components/layout/FormPage';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { PublishField } from '@/components/publish/PublishField';
import { SwitchField } from '@/components/ui/fields';
import { useDraft } from '@/lib/useDraft';
import { useSaveTopic, useTopic } from '../queries';
import {
  personDetails,
  type SubjectDraft,
  SubjectsEditor,
  toSubjectInputs,
} from './SubjectsEditor';
import { ContentFields, PlannedTimes, toFormState } from './TopicFields';

export function NewTopicPage() {
  return <TopicForm />;
}

export function EditTopicPage() {
  const { id = '' } = useParams();
  const { data, error } = useTopic(id);
  if (!data) return <PageNotLoaded error={error} />;
  return <TopicForm key={data.id} topic={data} />;
}

function TopicForm({ topic }: { topic?: TopicDto }) {
  const { t } = useTranslation();
  const saveTopic = useSaveTopic(topic?.id);
  const [form, change] = useDraft(() => toFormState(topic));
  const [subjects, setSubjects] = useState<SubjectDraft[]>(() =>
    (topic?.subjects ?? []).map((subject, index) => ({
      key: `saved-${index}`,
      type: subject.type,
      identifier: subject.userId ?? subject.name,
      name: '',
      email: subject.email ?? '',
      ...(subject.userId && personDetails(subject.userId, subject)),
    })),
  );
  const [loadedOpening] = useState(topic?.willOpenAt ?? null);
  // Once members can see it, somebody opens or closes it on its own page. Only taking its planned
  // opening away still needs the choice, or it would open at once.
  const canWait = (topic?.isDraft !== false || loadedOpening !== null) && !form.willOpenAt;

  const save = async () => {
    const { willOpenAt, opensByHand, ...rest } = form;
    const payload: CreateTopicPayload = {
      ...rest,
      // Left out when unchanged, so that saving an old form does not undo an opening by hand
      ...(willOpenAt === loadedOpening ? {} : { willOpenAt }),
      ...(canWait && { opensByHand }),
      subjects: toSubjectInputs(subjects),
    };
    const saved = await saveTopic.mutateAsync(payload);
    return `/topics/${saved.id}`;
  };

  return (
    <FormPage
      title={t(topic ? 'topics.form.editTitle' : 'topics.new')}
      back={
        topic
          ? { to: `/topics/${topic.id}`, label: topic.name }
          : { to: '/topics', label: t('topics.back') }
      }
      submitLabel={t(topic ? 'common.save' : 'common.create')}
      onSave={save}
      sections={[
        {
          id: 'content',
          label: t('common.formTabs.content'),
          content: <ContentFields form={form} change={change} topic={topic} />,
        },
        {
          id: 'publishing',
          label: t('topics.form.publishingTab'),
          content: (
            <>
              <PublishField
                id="topic-publish"
                value={form.publishedSince}
                isPublished={topic?.isDraft === false}
                onChange={(publishedSince) => change({ publishedSince })}
              />
              <PlannedTimes form={form} change={change} />
              <div className="flex flex-wrap gap-x-8">
                {canWait && (
                  <SwitchField
                    id="topic-opens-by-hand"
                    label={t('topics.form.opensByHand')}
                    checked={form.opensByHand}
                    onCheckedChange={(opensByHand) => change({ opensByHand })}
                  />
                )}
                <SwitchField
                  id="topic-appreciations"
                  label={t('topics.form.appreciations')}
                  checked={form.appreciations}
                  onCheckedChange={(appreciations) => change({ appreciations })}
                />
                {form.appreciations && (
                  <SwitchField
                    id="topic-anonymous"
                    label={t('topics.form.anonymousAppreciations')}
                    checked={!form.mustBeSigned}
                    onCheckedChange={(anonymous) => change({ mustBeSigned: !anonymous })}
                  />
                )}
              </div>
            </>
          ),
        },
        {
          id: 'documents',
          label: t('topics.form.peopleTab'),
          content: (
            <>
              <SubjectsEditor value={subjects} onChange={setSubjects} />
              <AttachmentsEditor
                value={form.attachments}
                onChange={(attachments) => change({ attachments })}
              />
            </>
          ),
        },
      ]}
    />
  );
}
