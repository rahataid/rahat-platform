import { mapUploadedBeneficiaryRow } from './sanitize-data';

describe('mapUploadedBeneficiaryRow family size', () => {
  it('adds the key the formula reads from the template column', () => {
    const { extras } = mapUploadedBeneficiaryRow({
      'Name*': 'A',
      'Number of Family Members': 6,
    });
    expect(extras).toEqual({
      number_of_family_members: 6,
      family_size: 6,
    });
  });
});
