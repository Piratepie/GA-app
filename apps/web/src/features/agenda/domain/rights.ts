import { type AgendaDto, SpeakerRequestType } from '@ga-app/shared';

/** What somebody can do from the menu of the Now page. The server decides again. */
export function plenaryRights(
  { currentItemId, canManage, canPropose, waiting, motions }: AgendaDto,
  isBanned: boolean,
) {
  const hasItem = currentItemId !== null;
  const isWaitingToRespond = waiting.some(
    ({ isOwn, type }) => isOwn && type === SpeakerRequestType.RESPONSE,
  );
  const hasProposed = motions.waiting.some(({ isOwn }) => isOwn);
  return {
    mayRespond: hasItem && !isBanned && !isWaitingToRespond,
    mayPropose: hasItem && (canManage || (canPropose && !hasProposed)),
    mayFinishItem: hasItem && canManage,
  };
}
