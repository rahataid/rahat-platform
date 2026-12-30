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
  ])('adds family_size from %s, keeping the original', (key, value) => {
    expect(withFamilySize({ [key]: value })).toEqual({
      [key]: value,
      family_size: 6,
    });
  });

  it('keeps a family_size that is already there', () => {
    const extras = { family_size: '4', number_of_family_members: 9 };
    expect(withFamilySize(extras)).toEqual(extras);
  });

  it.each(['', 'six', 0, -2, 2.5, null])('adds nothing for %p', (value) => {
    const extras = { number_of_family_members: value };
    expect(withFamilySize(extras)).toEqual(extras);
  });

  it.each([null, undefined])('returns %p unchanged', (extras) => {
    expect(withFamilySize(extras)).toBe(extras);
  });
});
