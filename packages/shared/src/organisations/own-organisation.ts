/**
 * The National Organisation somebody belongs to. The section code says it best, because ESN
 * Accounts can write the name of a country in another way than the list does.
 */
export function findOwnOrganisation<T extends { code: string; name: string }>(
  user: { sectionCode: string; country: string },
  organisations: readonly T[],
): T | undefined {
  const code = user.sectionCode.split('-')[0]?.trim().toUpperCase();
  const country = user.country.trim().toLowerCase();
  return (
    organisations.find((row) => row.code === code) ??
    organisations.find((row) => row.name.toLowerCase() === country)
  );
}
