/** Where one question, answer or appreciation can be opened. The server uses the same in e-mails. */
export const postLink = (topicId: string, postId: string) => `/topics/${topicId}?post=${postId}`;
