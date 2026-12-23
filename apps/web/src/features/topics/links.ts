/** Where one question, answer or live message can be opened. The server uses the same in e-mails. */
export function questionLink(topicId: string, questionId: string, answerId?: string): string {
  const answer = answerId ? `&answer=${answerId}` : '';
  return `/topics/${topicId}/standard?question=${questionId}${answer}`;
}

export function messageLink(topicId: string, messageId: string): string {
  return `/topics/${topicId}/live?message=${messageId}`;
}

/** Moves the screen, the keyboard and screen readers to what a link points at. */
export function goToElement(element: HTMLElement | null): void {
  element?.focus({ preventScroll: true });
  element?.scrollIntoView();
}
