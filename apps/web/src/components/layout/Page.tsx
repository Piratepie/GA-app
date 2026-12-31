import type { ReactNode } from 'react';

/** The parts of a page below each other. Every page uses it, so that they all have the same rhythm. */
export function Page({
  as: Tag = 'div',
  isOverview = false,
  children,
}: {
  as?: 'div' | 'article';
  /** A page of large parts that each stand on their own, such as the list of votes. */
  isOverview?: boolean;
  children: ReactNode;
}) {
  return <Tag className={isOverview ? 'space-y-8' : 'space-y-4 sm:space-y-5'}>{children}</Tag>;
}
