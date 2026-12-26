/** A path for the log. The address of a calendar subscription is a key, because calendar apps cannot sign in. */
export const loggablePath = (path: string): string =>
  path.replace(/(\/calendar\/subscription\/).+/, '$1...');
