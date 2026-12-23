interface Publishable {
  id: string;
  name: string;
  publishedSince: Date | null;
}

/** A link to a topic or vote. The names of drafts are only for those who can see drafts. */
export function toLink(
  entity: Publishable | null,
  canSeeDrafts: boolean,
  now: Date,
): { id: string; name: string | null } | null {
  if (!entity) return null;
  const isPublished = entity.publishedSince !== null && entity.publishedSince <= now;
  return { id: entity.id, name: canSeeDrafts || isPublished ? entity.name : null };
}
