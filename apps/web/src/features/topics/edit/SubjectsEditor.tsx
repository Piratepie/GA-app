import {
  formatUserOrigin,
  SubjectType,
  SubjectTypeSchema,
  type TopicSubjectInput,
  type UserSummaryDto,
} from '@ga-app/shared';
import { Plus, UserPlus, X } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { SuggestInput } from '@/components/ui/suggest-input';
import { createRandomId } from '@/lib/randomId';
import { useDebounced } from '@/lib/useDebounced';
import { usePeople } from '@/lib/usePeople';

export interface SubjectDraft {
  key: string;
  type: SubjectType;
  /** ESN username of a person, or the name of a section or country. */
  identifier: string;
  /** Of a person who never signed in here, as somebody of the team typed it. */
  name: string;
  email: string;
  /** What ESN Accounts told the app about a person. Empty until they sign in here once. */
  account?: Account | undefined;
  /** Not in the app yet, so the team fills in who it is instead of searching. */
  isNew?: boolean;
}

type Account = Pick<UserSummaryDto, 'name' | 'section' | 'country'>;

/** Everybody in ESN Accounts has a section or country, so without them nobody signed in yet. */
export const personDetails = (
  id: string,
  { name, section, country }: { name: string; section: string | null; country: string | null },
): Pick<SubjectDraft, 'name' | 'account' | 'isNew'> =>
  section || country
    ? {
        name: '',
        account: { name, section: section ?? '', country: country ?? '' },
        isNew: false,
      }
    : { name: name === id ? '' : name, account: undefined, isNew: true };

export function toSubjectInputs(subjects: readonly SubjectDraft[]): TopicSubjectInput[] {
  return subjects.map(({ type, identifier, name, email, account }) =>
    type === SubjectType.USER
      ? {
          type,
          userId: identifier.trim(),
          name: account ? '' : name.trim(),
          email: account ? null : email.trim() || null,
        }
      : { type, userId: null, name: identifier.trim(), email: email.trim() || null },
  );
}

/**
 * Who answers in the topic, live or not. They get an e-mail about questions, and people can answer.
 */
export function SubjectsEditor({
  value,
  onChange,
}: {
  value: SubjectDraft[];
  onChange: (subjects: SubjectDraft[]) => void;
}) {
  const { t } = useTranslation();
  const change = (key: string, patch: Partial<SubjectDraft>) =>
    onChange(value.map((subject) => (subject.key === key ? { ...subject, ...patch } : subject)));

  return (
    <fieldset className="space-y-2.5">
      <legend className="mb-1 text-sm font-semibold">{t('topics.form.subjects')}</legend>
      <p className="text-sm text-muted-foreground">{t('topics.form.subjectsHint')}</p>
      {value.map((subject, index) => {
        const number = index + 1;
        return (
          <div key={subject.key} className="flex flex-wrap items-start gap-2">
            <Select
              className="w-32"
              aria-label={t('topics.form.subjectType', { number })}
              value={subject.type}
              onChange={(event) =>
                change(subject.key, {
                  type: SubjectTypeSchema.parse(event.target.value),
                  identifier: '',
                  name: '',
                  account: undefined,
                  isNew: false,
                })
              }
            >
              {SubjectTypeSchema.options.map((type) => (
                <option key={type} value={type}>
                  {t(`topics.subjectTypes.${type}`)}
                </option>
              ))}
            </Select>
            {subject.type === SubjectType.USER ? (
              <PersonField
                number={number}
                subject={subject}
                onChange={(patch) => change(subject.key, patch)}
              />
            ) : (
              <Input
                className="w-auto min-w-[min(10rem,100%)] flex-1"
                aria-label={t('topics.form.subjectName', { number })}
                placeholder={t('topics.form.namePlaceholder')}
                value={subject.identifier}
                onChange={(event) => change(subject.key, { identifier: event.target.value })}
                required
              />
            )}
            {subject.type !== SubjectType.USER && (
              <Input
                type="email"
                className="w-auto min-w-[min(10rem,100%)] flex-1"
                aria-label={t('topics.form.subjectEmail', { number })}
                placeholder={t('topics.form.emailPlaceholder')}
                value={subject.email}
                onChange={(event) => change(subject.key, { email: event.target.value })}
              />
            )}
            <Button
              variant="outline"
              size="icon"
              aria-label={t('topics.form.removeSubject', { number })}
              onClick={() => onChange(value.filter((item) => item.key !== subject.key))}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        );
      })}
      <Button
        variant="outline"
        onClick={() =>
          onChange([
            ...value,
            { key: createRandomId(), type: 'USER', identifier: '', name: '', email: '' },
          ])
        }
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        {t('topics.form.addSubject')}
      </Button>
    </fieldset>
  );
}

const describe = (account: Account) =>
  [account.name, formatUserOrigin(account, 'both')].filter(Boolean).join(', ');

interface PersonProps {
  number: number;
  subject: SubjectDraft;
  onChange: (patch: Partial<SubjectDraft>) => void;
}

function PersonField(props: PersonProps) {
  return props.subject.isNew ? <NewPerson {...props} /> : <PersonChoice {...props} />;
}

/** Finds somebody who used the app before, by name, section, country or username. */
function PersonChoice({ number, subject: { identifier, account }, onChange }: PersonProps) {
  const { t } = useTranslation();
  const id = useId();
  const typed = identifier.trim();
  const term = useDebounced(typed);
  const people = usePeople('/users', account ? '' : term);
  const found = people.data?.users ?? [];
  const isMissing = !account && term.length >= 2 && people.isSuccess && found.length === 0;
  return (
    <div className="min-w-[min(10rem,100%)] flex-1 space-y-1">
      <SuggestInput
        aria-label={t('topics.form.person', { number })}
        aria-describedby={id}
        placeholder={t('topics.form.personPlaceholder')}
        // Nothing matches this, so the form cannot be saved with words that only search.
        pattern={account ? undefined : '(?!)'}
        title={account ? undefined : t('topics.form.choosePerson')}
        suggestions={found.map((user) => ({
          value: user.id,
          label: `${describe(user)} (${user.id})`,
        }))}
        value={identifier}
        onChange={(value) => {
          const known = found.find((user) => user.id === value.trim().toLowerCase());
          onChange({
            identifier: value,
            ...(known ? personDetails(known.id, known) : { account: undefined }),
          });
        }}
        autoCapitalize="none"
        spellCheck={false}
        required
      />
      <p id={id} className="text-sm text-muted-foreground empty:hidden">
        {account ? describe(account) : isMissing && t('topics.form.personMissing')}
      </p>
      {!account && (
        <Button
          variant={isMissing ? 'outline' : 'ghost'}
          size="sm"
          onClick={() =>
            // Two words are a name, and one is more likely a username.
            onChange({
              isNew: true,
              ...(/\s/.test(typed) ? { name: typed, identifier: '' } : { identifier: typed }),
            })
          }
        >
          <UserPlus className="size-4" aria-hidden="true" />
          {t('topics.form.newPerson')}
        </Button>
      )}
    </div>
  );
}

/** Somebody ESN Accounts told nothing about yet. The username is how the app recognises them. */
function NewPerson({ number, subject: { identifier, name, email }, onChange }: PersonProps) {
  const { t } = useTranslation();
  const id = useId();
  const username = identifier.trim().toLowerCase();
  const found = usePeople('/users', useDebounced(username)).data?.users;
  const known = found?.find((user) => user.id === username);
  const details = known && personDetails(known.id, known);
  const account = details?.account;
  return (
    <fieldset
      aria-label={t('topics.form.person', { number })}
      className="grid min-w-[min(10rem,100%)] flex-1 gap-3 lg:grid-cols-3"
    >
      <Field
        id={`${id}-username`}
        label={t('topics.form.username')}
        hint={account ? describe(account) : t('topics.form.usernameHint')}
      >
        <Input
          id={`${id}-username`}
          value={identifier}
          onChange={(event) => onChange({ identifier: event.target.value })}
          pattern="\s*\S+\s*"
          autoCapitalize="none"
          spellCheck={false}
          required
        />
      </Field>
      {/* Of somebody with an account, ESN Accounts knows the rest. */}
      {!account && (
        <>
          <Field id={`${id}-name`} label={t('topics.form.fullName')}>
            <Input
              id={`${id}-name`}
              // What the team typed for this username before is there at once.
              value={name || (details?.name ?? '')}
              onChange={(event) => onChange({ name: event.target.value })}
              required
            />
          </Field>
          <Field
            id={`${id}-email`}
            label={t('topics.form.emailPlaceholder')}
            hint={t('topics.form.emailHint')}
          >
            <Input
              id={`${id}-email`}
              type="email"
              value={email}
              onChange={(event) => onChange({ email: event.target.value })}
            />
          </Field>
        </>
      )}
    </fieldset>
  );
}
