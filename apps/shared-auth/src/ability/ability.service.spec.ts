import { PrismaService } from '@rumsan/prisma';
import Redis from 'ioredis';
import { AbilityService } from './ability.service';

describe('AbilityService.getUserRoles', () => {
  const build = (rows: { Role: { name: string } }[]) => {
    const findMany = jest.fn().mockResolvedValue(rows);
    const prisma = { userRole: { findMany } } as unknown as PrismaService;
    return { service: new AbilityService(prisma, {} as Redis), findMany };
  };

  it('returns global and project role names', async () => {
    const { service, findMany } = build([
      { Role: { name: 'User' } },
      { Role: { name: 'Finance Reviewer' } },
    ]);

    await expect(service.getUserRoles(7, 'p1')).resolves.toEqual({
      roles: ['User', 'Finance Reviewer'],
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            { userId: 7, xrefId: null },
            { userId: 7, xrefId: 'p1' },
          ],
        },
      })
    );
  });

  it('only global roles without a project', async () => {
    const { service, findMany } = build([{ Role: { name: 'User' } }]);

    await service.getUserRoles(7);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 7, xrefId: null } })
    );
  });

  it('returns no roles without a user id', async () => {
    const { service, findMany } = build([{ Role: { name: 'Admin' } }]);

    await expect(
      service.getUserRoles(undefined as unknown as number, 'p1')
    ).resolves.toEqual({ roles: [] });
    expect(findMany).not.toHaveBeenCalled();
  });

  it('drops duplicate names', async () => {
    const { service } = build([
      { Role: { name: 'User' } },
      { Role: { name: 'User' } },
    ]);

    await expect(service.getUserRoles(7, 'p1')).resolves.toEqual({
      roles: ['User'],
    });
  });
});
