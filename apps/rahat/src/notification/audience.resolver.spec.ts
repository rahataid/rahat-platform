// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.
import { AudienceResolver } from './audience.resolver';

describe('AudienceResolver all-projects roles', () => {
  const build = () => {
    const userRole = { findMany: jest.fn().mockResolvedValue([]) };
    const prisma = { userRole, user: { findMany: jest.fn() } } as any;
    return { resolver: new AudienceResolver(prisma), userRole };
  };

  it('counts * holders as project members', async () => {
    const { resolver, userRole } = build();
    await resolver.resolve(
      [{ type: 'PROJECT_MEMBERS', value: null, exclude: false }],
      'p1'
    );
    expect(userRole.findMany.mock.calls[0][0].where.AND).toContainEqual({
      xrefId: { in: ['p1', '*'] },
    });
  });

  it('includes * rows when matching roles in a project', async () => {
    const { resolver, userRole } = build();
    await resolver.resolve(
      [{ type: 'ROLE', value: 'Manager', exclude: false }],
      'p1'
    );
    expect(JSON.stringify(userRole.findMany.mock.calls[0][0].where)).toContain(
      '{"xrefId":{"in":["p1","*"]}}'
    );
  });
});
