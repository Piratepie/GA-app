import type {
  AgendaAmendmentDto,
  AgendaAmendmentListDto,
  TopicProceduralQuestionDto,
} from '@ga-app/shared';

export type QuestionState = AgendaAmendmentDto['status'] | 'DISCUSSED' | 'ANSWERED' | 'COMPLETED';

/** A procedural question of an event, wherever somebody asked it. */
export type ProceduralQuestion = {
  id: string;
  state: QuestionState;
  /** Somebody still has to deal with it. */
  isOpen: boolean;
} & (
  | { amendment: AgendaAmendmentDto; post?: never }
  | { post: TopicProceduralQuestionDto; amendment?: never }
);

function stateInTopic(post: TopicProceduralQuestionDto): QuestionState {
  if (post.completedAt) return 'COMPLETED';
  if (post.isDiscussed) return 'DISCUSSED';
  return post.numOfAnswers > 0 ? 'ANSWERED' : 'SUBMITTED';
}

/** Those that wait come first, in the order in which people asked them. Then the others, newest first. */
export function proceduralQuestions({
  amendments,
  fromTopics,
}: Pick<AgendaAmendmentListDto, 'amendments' | 'fromTopics'>): ProceduralQuestion[] {
  const all: ProceduralQuestion[] = [
    ...amendments.map((amendment) => ({
      id: amendment.id,
      state: amendment.status,
      isOpen: amendment.status === 'SUBMITTED',
      amendment,
    })),
    ...fromTopics.map((post) => ({
      id: post.id,
      state: stateInTopic(post),
      isOpen: post.completedAt === null,
      post,
    })),
  ];
  const askedAt = ({ amendment, post }: ProceduralQuestion) =>
    Date.parse((amendment ?? post).createdAt);
  return all.sort((a, b) => {
    if (a.isOpen !== b.isOpen) return a.isOpen ? -1 : 1;
    return a.isOpen ? askedAt(a) - askedAt(b) : askedAt(b) - askedAt(a);
  });
}
