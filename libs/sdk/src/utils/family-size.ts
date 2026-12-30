// The one extras key for family size, as Community Tool stores it. Read by AA's
// family size formula and the family member stats.
export const FAMILY_SIZE_KEY = 'family_size';

// Other names the field goes by in uploads and Community Tool, compared without
// case, spaces or punctuation. The first one with a usable value wins.
const ALIASES = [
  'familysize',
  'totalnumberoffamilymembers',
  'numberoffamilymembers',
  'totalfamilymembers',
  'nooffamilymembers',
  'familymemberssize',
  'familymembers',
  'householdsize',
];

const simplify = (key: string) => key.toLowerCase().replace(/[^a-z0-9]/g, '');

// Adds FAMILY_SIZE_KEY from whichever alias holds a whole number above 0.
export function withFamilySize<
  T extends Record<string, unknown> | null | undefined
>(extras: T): T {
  if (!extras) return extras;

  const current = extras[FAMILY_SIZE_KEY];
  if (current !== undefined && current !== null && current !== '') {
    return extras;
  }

  const bySimpleKey = new Map(
    Object.entries(extras).map(([key, value]) => [simplify(key), value])
  );
  const size = ALIASES.map((alias) => Number(bySimpleKey.get(alias))).find(
    (value) => Number.isInteger(value) && value > 0
  );

  return size ? { ...extras, [FAMILY_SIZE_KEY]: size } : extras;
}
