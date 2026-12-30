import { withFamilySize } from '../utils/family-size';

describe('withFamilySize', () => {
  it.each([
    ['number_of_family_members', '6'],
    ['Number of Family Members', 6],
    ['numberOfFamilyMembers', ' 6 '],
    ['total_number_of_family_members', 6],
    ['total_family_members', 6],
    ['Family Size', '6'],
    ['Family Members Size', 6],
    ['household_size', 6],
    ['family_size', '6'],
  ])('stores %s as family_size only', (key, value) => {
    expect(withFamilySize({ [key]: value, village: 'A' })).toEqual({
      village: 'A',
      family_size: 6,
    });
  });

  it('prefers family_size and drops the other names', () => {
    const extras = { family_size: '4', number_of_family_members: 9 };
    expect(withFamilySize(extras)).toEqual({ family_size: 4 });
  });

  it.each(['', 'six', 0, -2, 2.5, null])('adds nothing for %p', (value) => {
    const extras = { number_of_family_members: value };
    expect(withFamilySize(extras)).toEqual(extras);
  });

  it('leaves other keys, and family keys that hold no size, untouched', () => {
    const extras = {
      family_members: 'Ram, Sita',
      household_size: '5-7',
      number_of_family_members: 6,
      total_male_members: 3,
    };
    expect(withFamilySize(extras)).toEqual({
      family_members: 'Ram, Sita',
      household_size: '5-7',
      total_male_members: 3,
      family_size: 6,
    });
  });

  it.each([true, ['5']])('does not read %p as a size', (value) => {
    const extras = { family_members: value };
    expect(withFamilySize(extras)).toEqual(extras);
  });

  it.each([null, undefined])('returns %p unchanged', (extras) => {
    expect(withFamilySize(extras)).toBe(extras);
  });
});
