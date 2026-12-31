import {
  VotingSessionStatus,
  type VotingSessionSummaryDto,
  VotingSessionType,
} from '@ga-app/shared';

export interface SessionFilter {
  archived: boolean;
  /** Empty for all events. */
  eventId: string;
}

export type SessionAction =
  'archive' | 'unarchive' | 'duplicate' | 'stop' | 'check-early-end' | 'publish-results';

type State = Pick<VotingSessionSummaryDto, 'status'>;

/** Members can see it. */
export const isPublished = ({ status }: State): boolean =>
  status !== VotingSessionStatus.DRAFT && status !== VotingSessionStatus.SCHEDULED;

/** Nobody can vote any more, whether the results are out or not. */
export const isOver = ({ status }: State): boolean =>
  status === VotingSessionStatus.ENDED || status === VotingSessionStatus.PUBLISHED;

/** People vote in the app, unlike a show of hands or a roll call. */
export const isOnForm = ({ type }: Pick<VotingSessionSummaryDto, 'type'>): boolean =>
  type === VotingSessionType.FORM_SECRET || type === VotingSessionType.FORM_PUBLIC;

/** Whether people can take part right now. */
export const goesOn = ({ status }: Pick<VotingSessionSummaryDto, 'status'>): boolean =>
  status === VotingSessionStatus.OPEN;
