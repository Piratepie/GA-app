/** What somebody can upvote, or clap for. */
export type ReactionTarget = { topicId: string; id: string } & (
  | { type: 'message' | 'question' }
  | { type: 'answer'; questionId: string }
);
