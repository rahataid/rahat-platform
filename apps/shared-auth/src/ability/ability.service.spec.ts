// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.
import { PrismaService } from '@rumsan/prisma';
import Redis from 'ioredis';
import { AbilityService } from './ability.service';

describe('all-projects roles', () => {
  const build = () => {
    const redis = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue('OK'),
    };
    const findMany = jest
      .fn()
      .mockResolvedValue([
        { Role: { Permission: [{ action: 'read', subject: 'x' }] } },
      ]);
    const prisma = { userRole: { findMany } } as unknown as PrismaService;
    const service = new AbilityService(prisma, redis as unknown as Redis);
    return { service, findMany };
  };
  const check = { userId: 7, action: 'read', subject: 'x' };

  it('counts only the project, * and Admin rows in a project check', async () => {
    const { service, findMany } = build();
    await service.checkAbility({ ...check, projectId: 'p1' });
    expect(findMany.mock.calls[0][0].where).toEqual({
      userId: 7,
      OR: [
        { xrefId: { in: ['p1', '*'] } },
        { xrefId: null, Role: { name: 'Admin' } },
      ],
    });
  });

  it('leaves * rows out of a platform check', async () => {
    const { service, findMany } = build();
    await service.checkAbility(check);
    expect(findMany.mock.calls[0][0].where).toEqual({
      userId: 7,
      xrefId: null,
    });
  });
});
