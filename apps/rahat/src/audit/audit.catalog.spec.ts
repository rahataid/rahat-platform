import { MS_ACTIONS } from '@rahataid/sdk';
import { fallbackEntry, getCatalog, inferKind, resolveProjectAction } from './audit.catalog';
import { AUDIT_CATALOG_OVERRIDES } from './audit.catalog.overrides';

const allActionValues = (): string[] => {
  const out: string[] = [];
  const walk = (n: any) =>
    Object.values(n).forEach((v) => (typeof v === 'string' ? out.push(v) : v && walk(v)));
  walk(MS_ACTIONS);
  return out;
};

describe('audit catalog', () => {
  it('resolves every MS_ACTIONS value with a label, module and kind', () => {
    for (const action of allActionValues()) {
      const e = resolveProjectAction(action);
      expect(e.keyPath).toBeTruthy();
      expect(e.label).toBeTruthy();
      expect(['READ', 'WRITE']).toContain(e.kind);
    }
    expect(getCatalog().size).toBeGreaterThan(400);
  });

  it('only overrides actions that exist in MS_ACTIONS', () => {
    const known = new Set(allActionValues());
    for (const key of Object.keys(AUDIT_CATALOG_OVERRIDES)) {
      expect(known.has(key)).toBe(true);
    }
  });

  it('makes AA payout actions readable', () => {
    const trigger = resolveProjectAction(MS_ACTIONS.AAPROJECT.PAYOUT.TRIGGER_PAYOUT);
    expect(trigger).toMatchObject({
      keyPath: 'AAPROJECT.PAYOUT.TRIGGER_PAYOUT',
      module: 'AA · Payout',
      label: 'Trigger payout',
      kind: 'WRITE',
      entityType: 'payout',
      entityIdFrom: ['payload.uuid'],
    });
    expect(trigger.summary).toContain('{payload.uuid}');

    const logs = resolveProjectAction(MS_ACTIONS.AAPROJECT.PAYOUT.GET_PAYOUT_LOGS);
    expect(logs).toMatchObject({ label: 'Get payout logs', kind: 'READ' });
  });

  it('labels the triggers microservice actions under Triggers', () => {
    const e = resolveProjectAction((MS_ACTIONS as any).MS_TRIGGERS.ADD);
    expect(e.module).toBe('Triggers'); // 'Triggers · Triggers' is collapsed
    expect(resolveProjectAction((MS_ACTIONS as any).MS_PHASES.CREATE).module).toBe('Triggers · Phases');
    expect(e.kind).toBe('WRITE');
  });

  it('infers read and write from the key name', () => {
    expect(inferKind('GET_ALL')).toBe('READ');
    expect(inferKind('LIST_BY_GROUP')).toBe('READ');
    expect(inferKind('LINE_STATS')).toBe('READ');
    expect(inferKind('BROAD_CAST_STATUS_COUNT')).toBe('READ');
    expect(inferKind('getPayoutLogs')).toBe('READ');
    expect(inferKind('TRIGGER_PAYOUT')).toBe('WRITE');
    expect(inferKind('EXPORT_PAYOUT_LOGS')).toBe('WRITE'); // exports move data out: shown by default
    expect(inferKind('UPDATE_STATS_SOURCE')).toBe('READ'); // known limitation: fix with an override
  });

  it('falls back to the raw string for unknown actions', () => {
    expect(resolveProjectAction('cambodia.app.test')).toMatchObject({
      keyPath: null,
      module: 'Cambodia',
      label: 'Test',
      kind: 'WRITE',
    });
    expect(fallbackEntry('').label).toBe('Unknown');
    expect(resolveProjectAction('unknown').label).toBe('Unknown');
  });
});
