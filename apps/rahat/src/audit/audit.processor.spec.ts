import { AuditProcessor } from './audit.processor';
import { AuditService } from './audit.service';
import { AuditRecord } from './audit.types';

const record = (over: Partial<AuditRecord> = {}): AuditRecord => ({
  requestId: 'req-1',
  actorType: 'USER',
  actorId: 'user-1',
  actorName: 'Ram',
  actorRoles: ['Manager'],
  sessionId: null,
  impersonatedBy: null,
  method: 'POST',
  path: '/v1/projects/:uuid/actions',
  url: '/v1/projects/11111111-1111-1111-1111-111111111111/actions',
  kind: 'WRITE',
  action: 'aa.payout.triggerPayout',
  actionKey: 'AAPROJECT.PAYOUT.TRIGGER_PAYOUT',
  actionLabel: 'Trigger payout',
  module: 'AA · Payout',
  summaryTemplate: 'Triggered payout {payload.uuid}',
  attemptTemplate: null,
  entityType: 'payout',
  entityId: 'p1',
  resultRef: null,
  projectId: '11111111-1111-1111-1111-111111111111',
  params: { uuid: '11111111-1111-1111-1111-111111111111' },
  query: null,
  body: { action: 'aa.payout.triggerPayout', payload: { uuid: 'p1', otp: '***' } },
  bodyTruncated: false,
  file: null,
  outcome: 'SUCCESS',
  statusCode: 201,
  errorCode: null,
  errorMessage: null,
  ip: '1.1.1.1',
  userAgent: 'jest',
  durationMs: 12,
  occurredAt: '2026-12-16T10:42:00.000Z',
  ...over,
});

describe('AuditProcessor', () => {
  const prisma = {
    auditLog: { create: jest.fn() },
    project: { findUnique: jest.fn() },
  };
  let processor: AuditProcessor;

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.project.findUnique.mockResolvedValue({ name: 'Flood Response 2026', type: 'aa' });
    processor = new AuditProcessor(prisma as any);
  });

  it('writes the record with project name, type and rendered summary', async () => {
    await processor.write({ data: record() } as any);
    const data = prisma.auditLog.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      requestId: 'req-1',
      action: 'aa.payout.triggerPayout',
      actionLabel: 'Trigger payout',
      summary: 'Triggered payout p1',
      projectName: 'Flood Response 2026',
      projectType: 'aa',
      query: undefined,
      file: undefined,
    });
    expect(data.occurredAt).toEqual(new Date('2026-12-16T10:42:00.000Z'));
    expect(data).not.toHaveProperty('summaryTemplate');
  });

  it('uses the default sentence without a template, and caches the project lookup', async () => {
    await processor.write({ data: record({ summaryTemplate: null }) } as any);
    await processor.write({ data: record({ summaryTemplate: null }) } as any);
    expect(prisma.auditLog.create.mock.calls[0][0].data.summary).toBe(
      'Trigger payout · payout p1 · in Flood Response 2026'
    );
    expect(prisma.project.findUnique).toHaveBeenCalledTimes(1);
  });

  it('renders templates from an outlined (truncated) body', async () => {
    await processor.write({
      data: record({ body: { _truncated: true, originalBytes: 1e6, outline: { payload: { uuid: 'p7' } } } }),
    } as any);
    expect(prisma.auditLog.create.mock.calls[0][0].data.summary).toBe('Triggered payout p7');
  });

  const summaryOf = async (over: Partial<AuditRecord>) => {
    prisma.auditLog.create.mockClear();
    await processor.write({ data: record(over) } as any);
    return prisma.auditLog.create.mock.calls[0][0].data;
  };
  const route = {
    path: '/v1/auth/login',
    projectId: null,
    summaryTemplate: '{user_name} logged in using OTP',
    attemptTemplate: 'log in using OTP',
  };

  it('words failed and refused route calls as attempts', async () => {
    expect((await summaryOf(route)).summary).toBe('Ram logged in using OTP');
    expect((await summaryOf({ ...route, outcome: 'FAILED' })).summary).toBe('Ram could not log in using OTP');
    expect(
      (await summaryOf({ ...route, outcome: 'DENIED', actorName: null, actorType: 'ANONYMOUS' })).summary
    ).toBe('A user was not allowed to log in using OTP');
    expect(await summaryOf(route)).not.toHaveProperty('attemptTemplate');
  });

  it('prefixes the default sentence of a failed route without wording', async () => {
    const over = { path: '/v1/x', projectId: null, summaryTemplate: null, actionLabel: 'Sync', entityType: null, entityId: null };
    expect((await summaryOf({ ...over, outcome: 'FAILED' })).summary).toBe('Failed: Sync');
    expect((await summaryOf({ ...over, outcome: 'DENIED' })).summary).toBe('Denied: Sync');
  });

  it('claims neither success nor failure when no result was received', async () => {
    const lost = 'Ram tried to log in using OTP, but no result was received';
    expect((await summaryOf({ ...route, outcome: 'FAILED', statusCode: 499 })).summary).toBe(lost);
    expect((await summaryOf({ ...route, outcome: 'FAILED', statusCode: 500, errorCode: 'TimeoutError' })).summary).toBe(lost);
    const unworded = { path: '/v1/x', projectId: null, summaryTemplate: null, actionLabel: 'Sync', entityType: null, entityId: null };
    expect((await summaryOf({ ...unworded, outcome: 'FAILED', statusCode: 499 })).summary).toBe('No result received: Sync');
  });

  it('leaves failed project actions as they were', async () => {
    expect((await summaryOf({ outcome: 'FAILED' })).summary).toBe('Triggered payout p1');
  });

  it('skips the project lookup for ids that are not uuids', async () => {
    await processor.write({ data: record({ projectId: 'not-a-uuid', summaryTemplate: null }) } as any);
    expect(prisma.project.findUnique).not.toHaveBeenCalled();
    expect(prisma.auditLog.create.mock.calls[0][0].data.projectName).toBeNull();
  });
});

describe('AuditService.buildWhere', () => {
  const service = new AuditService({} as any);

  it('defaults to writes plus failed and denied calls', () => {
    expect(service.buildWhere({})).toEqual({
      AND: [{ OR: [{ kind: 'WRITE' }, { outcome: { in: ['FAILED', 'DENIED'] } }] }],
    });
  });

  it('shows everything with includeReads, and an explicit kind replaces the default', () => {
    expect(service.buildWhere({ includeReads: true })).toEqual({});
    expect(service.buildWhere({ kind: 'READ' })).toEqual({ AND: [{ kind: 'READ' }] });
  });

  it('combines filters', () => {
    const from = new Date('2026-12-01');
    const where = service.buildWhere({ includeReads: true, projectId: 'p', outcome: 'FAILED', from, q: 'payout' });
    expect(where.AND).toEqual([
      { outcome: 'FAILED' },
      { projectId: 'p' },
      { occurredAt: { gte: from } },
      {
        OR: [
          { actionLabel: { contains: 'payout', mode: 'insensitive' } },
          { summary: { contains: 'payout', mode: 'insensitive' } },
          { actorName: { contains: 'payout', mode: 'insensitive' } },
        ],
      },
    ]);
  });
});
