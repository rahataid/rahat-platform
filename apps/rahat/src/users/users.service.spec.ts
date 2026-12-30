// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.
import { UsersService } from './users.service';

const build = () => {
  const prisma = {
    user: { findUnique: jest.fn().mockResolvedValue({ id: 7 }) },
    userRole: {
      findMany: jest.fn().mockResolvedValue([]),
    },
  };
  const service = Object.create(UsersService.prototype) as UsersService;
  Object.assign(service, { prisma });
  const where = () => prisma.userRole.findMany.mock.calls[0][0].where;
  return { service, where };
};

describe('UsersService project roles', () => {
  it('getUserAbilitiesInProject counts only the project, * and Admin roles', async () => {
    const { service, where } = build();
    await service.getUserAbilitiesInProject('u1', 'p1');
    expect(where().OR).toEqual([
      { xrefId: { in: ['p1', '*'] } },
      { xrefId: null, Role: { name: 'Admin' } },
    ]);
  });
});
