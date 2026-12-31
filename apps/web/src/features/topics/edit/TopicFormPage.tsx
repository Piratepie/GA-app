import { type CreateTopicPayload, SubjectType, type TopicDto, TopicType } from '@ga-app/shared';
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
import { type SubjectDraft, SubjectsEditor, toSubjectInputs } from './SubjectsEditor';
import { ContentFields, PlannedTimes, RolesField, toFormState } from './TopicFields';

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
      email: subject.type === SubjectType.USER ? '' : (subject.email ?? ''),
    })),
  );
  const isLive = form.type === TopicType.LIVE;
  const [opensAsPlanned, setOpensAsPlanned] = useState(Boolean(isLive && topic?.willOpenAt));

  const [loadedOpening] = useState(topic?.willOpenAt ?? null);

  const save = async () => {
    const { willOpenAt: chosenOpening, ...rest } = form;
    const willOpenAt = isLive ? (opensAsPlanned ? form.shouldBeLiveAt : null) : chosenOpening;
    const payload: CreateTopicPayload = {
      ...rest,
      // Left out when unchanged, so that saving an old form does not undo an opening by hand
      ...(willOpenAt === loadedOpening ? {} : { willOpenAt }),
      appreciations: isLive && form.appreciations,
      acceptAnswersUntil: isLive ? null : form.acceptAnswersUntil,
      shouldBeLiveAt: isLive ? form.shouldBeLiveAt : null,
      subjects: isLive ? [] : toSubjectInputs(subjects),
    };
    const saved = await saveTopic.mutateAsync(payload);
    return `/topics/${saved.id}/${saved.type === TopicType.LIVE ? 'live' : 'standard'}`;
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
              <PlannedTimes form={form} change={change} opensAsPlanned={opensAsPlanned} />
              {isLive && (
                <div className="flex flex-wrap gap-x-8">
                  <SwitchField
                    id="topic-opens-as-planned"
                    label={t('topics.form.opensAsPlanned')}
                    checked={opensAsPlanned}
                    onCheckedChange={setOpensAsPlanned}
                  />
                  <SwitchField
                    id="topic-signed"
                    label={t('topics.form.mustBeSigned')}
                    checked={form.mustBeSigned}
                    onCheckedChange={(mustBeSigned) => change({ mustBeSigned })}
                  />
                  <SwitchField
                    id="topic-appreciations"
                    label={t('topics.form.appreciations')}
                    checked={form.appreciations}
                    onCheckedChange={(appreciations) => change({ appreciations })}
                  />
                </div>
              )}
              <RolesField
                value={form.rolesAbleToInteract}
                onChange={(rolesAbleToInteract) => change({ rolesAbleToInteract })}
              />
            </>
          ),
        },
        {
          id: 'documents',
          label: t(isLive ? 'common.formTabs.documents' : 'topics.form.peopleTab'),
          content: (
            <>
              {!isLive && <SubjectsEditor value={subjects} onChange={setSubjects} />}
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
