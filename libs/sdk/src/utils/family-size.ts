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

const toSize = (value: unknown) => {
  const size =
    typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;
  return Number.isInteger(size) && size > 0 ? size : undefined;
};

export function withFamilySize<T>(extras: T): T {
  const entries = Object.entries(extras ?? {});
  const bySimpleKey = new Map(
    entries.map(([key, value]) => [simplify(key), value])
  );
  const size = ALIASES.map((alias) => toSize(bySimpleKey.get(alias))).find(
    Boolean
  );
  if (!size) return extras;

  const others = entries.filter(
    ([key, value]) => !ALIASES.includes(simplify(key)) || !toSize(value)
  );
  const stored = { ...Object.fromEntries(others), [FAMILY_SIZE_KEY]: size };
  return stored as unknown as T;
}
