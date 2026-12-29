import { MS_ACTIONS } from '@rahataid/sdk';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  captureBody,
  defaultSummary,
  extractError,
  isProjectActionRoute,
  isSecretKey,
  maskPayload,
  MASK,
  outcomeFromStatus,
  pickEntityId,
  pickResultRef,
  projectActionInfo,
  renderSummary,
  resolveActor,
  resolveIp,
  routeActionInfo,
  actorDisplayName, actorFromLogin,
} from './audit.context';

describe('resolveActor', () => {
  it('reads a logged-in user (including vendors)', () => {
    const a = resolveActor({ uuid: 'u1', name: 'Ram', roles: ['Vendor'], sessionId: 's1' });
    expect(a).toEqual({
      actorType: 'USER', actorId: 'u1', actorName: 'Ram', actorRoles: ['Vendor'], sessionId: 's1', impersonatedBy: null,
    });
  });

  it('records a service impersonating a user as that user, with impersonatedBy', () => {
    const a = resolveActor({ uuid: 'u1', name: 'Ram', roles: ['Admin'], isServiceRequest: true, serviceName: 'aa', impersonatedBy: 'aa' });
    expect(a.actorType).toBe('USER');
    expect(a.impersonatedBy).toBe('aa');
  });

  it('reads a service token', () => {
    const a = resolveActor({ isServiceRequest: true, role: 'INTERNAL_SERVICE', clientId: 'c1', serviceName: 'aa-svc' });
    expect(a).toMatchObject({ actorType: 'SERVICE', actorId: 'c1', actorName: 'aa-svc' });
  });

  it('reads a signed external app and falls back to anonymous', () => {
    expect(resolveActor(undefined, { 'auth-address': '0xabc' })).toMatchObject({ actorType: 'APP', actorId: '0xabc' });
    expect(resolveActor(undefined, {})).toMatchObject({ actorType: 'ANONYMOUS', actorId: null });
  });

  it('takes role names from role objects', () => {
    expect(resolveActor({ uuid: 'u', roles: [{ name: 'Admin' }] }).actorRoles).toEqual(['Admin']);
  });
});

describe('resolveIp', () => {
  it('prefers the first x-forwarded-for hop', () => {
    expect(resolveIp({ 'x-forwarded-for': '1.1.1.1, 10.0.0.1' }, '10.0.0.2')).toBe('1.1.1.1');
    expect(resolveIp({}, '10.0.0.2')).toBe('10.0.0.2');
  });
});

describe('masking', () => {
  it('masks secrets at any depth and in arrays, and keeps domain fields', () => {
    const out = maskPayload({
      email: 'a@b.c',
      password: 'p',
      payload: {
        otp: '1234',
        tokenAddress: '0x1',
        tokens: 10,
        wallets: [{ privateKey: 'k', address: '0x2' }, { adminPrivateKey: 'k2' }],
        deep: { seed_phrase: 'x', otpCode: '9', 'auth-signature': 's', walletPrivateKey: 'w', secretKey: 'z' },
      },
    });
    expect(out.password).toBe(MASK);
    expect(out.email).toBe('a@b.c');
    expect(out.payload.otp).toBe(MASK);
    expect(out.payload.tokenAddress).toBe('0x1');
    expect(out.payload.tokens).toBe(10);
    expect(out.payload.wallets[0]).toEqual({ privateKey: MASK, address: '0x2' });
    expect(out.payload.wallets[1].adminPrivateKey).toBe(MASK);
    expect(Object.values(out.payload.deep)).toEqual([MASK, MASK, MASK, MASK, MASK]);
  });

  it('does not treat lookalike keys as secrets', () => {
    for (const k of ['shipping', 'mapping', 'tokenId', 'passport', 'seeded', 'description']) {
      expect(isSecretKey(k)).toBe(false);
    }
  });

  it('survives cycles and does not touch the original', () => {
    const o: any = { a: 1, password: 'x' };
    o.self = o;
    const out = maskPayload(o);
    expect(out.self).toBe('[Circular]');
    expect(o.password).toBe('x');
  });
});

describe('captureBody', () => {
  it('keeps a small body, masked', () => {
    expect(captureBody({ a: 1, pin: '1' }, 1000)).toEqual({ body: { a: 1, pin: MASK }, truncated: false });
    expect(captureBody({}, 1000)).toEqual({ body: null, truncated: false });
  });

  it('outlines a large body with array lengths', () => {
    const big = { action: 'x', payload: { data: Array.from({ length: 5000 }, (_, i) => ({ i, name: 'n' })) } };
    const { body, truncated } = captureBody(big, 1024);
    expect(truncated).toBe(true);
    expect(body._truncated).toBe(true);
    expect(body.outline).toEqual({ action: 'x', payload: { data: '[Array(5000)]' } });
  });

  it('outlines without copying when Content-Length is over the cap', () => {
    const { body } = captureBody({ action: 'x', password: 'p' }, 10, 999999);
    expect(body).toEqual({ _truncated: true, originalBytes: 999999, outline: { action: 'x', password: MASK } });
  });
});

describe('project actions', () => {
  it('recognises the three project-action routes', () => {
    expect(isProjectActionRoute('/v1/projects/:uuid/actions')).toBe(true);
    expect(isProjectActionRoute('/v1/projects/actions')).toBe(true);
    expect(isProjectActionRoute('/v1/projects/:uuid/upload')).toBe(true);
    expect(isProjectActionRoute('/v1/projects/:uuid')).toBe(false);
  });

  it('reads action, project and kind from the body', () => {
    const info = projectActionInfo(
      { action: MS_ACTIONS.AAPROJECT.PAYOUT.TRIGGER_PAYOUT, payload: { uuid: 'p1' } },
      { uuid: 'proj-1' }
    );
    expect(info).toMatchObject({ kind: 'WRITE', action: 'aa.payout.triggerPayout', projectId: 'proj-1', entityType: 'payout' });
  });

  it('uses payload.appId when the route has no project uuid', () => {
    expect(projectActionInfo({ action: 'ms.jobs.triggers.add', payload: { appId: 'app-1' } }).projectId).toBe('app-1');
  });

  it('parses the JSON-string payload of the upload route', () => {
    expect(projectActionInfo({ action: 'x', payload: '{"appId":"a"}' }).projectId).toBe('a');
    expect(projectActionInfo({ action: 'x', payload: 'not json' }).projectId).toBeNull();
  });

  it('handles a missing action', () => {
    expect(projectActionInfo({}).action).toBe('unknown');
  });
});

describe('routeActionInfo', () => {
  it('names regular routes from controller and handler', () => {
    const info = routeActionInfo({
      method: 'PATCH', controller: 'BeneficiaryController', handler: 'updateBeneficiary',
      routePath: '/v1/beneficiaries/:uuid', params: { uuid: 'b1' },
    });
    expect(info).toMatchObject({
      kind: 'WRITE', action: 'BeneficiaryController.updateBeneficiary', actionLabel: 'Updated beneficiary',
      module: 'Beneficiary', entityType: 'beneficiaries',
    });
    expect(pickEntityId(info.entityIdFrom, { params: { uuid: 'b1' } })).toBe('b1');
  });

  it('treats GET as READ and honours @AuditAction', () => {
    expect(routeActionInfo({ method: 'GET', routePath: '/v1/x' }).kind).toBe('READ');
    const info = routeActionInfo({ method: 'POST', meta: { action: 'auth.login', label: 'Log in', kind: 'WRITE' } });
    expect(info).toMatchObject({ action: 'auth.login', actionLabel: 'Log in' });
  });

  it('sets projectId on /projects/:uuid routes', () => {
    expect(routeActionInfo({ method: 'PATCH', routePath: '/v1/projects/:uuid', params: { uuid: 'p' } }).projectId).toBe('p');
  });

  it('names a denied call with no handler context by method and route', () => {
    expect(routeActionInfo({ method: 'DELETE', routePath: '/v1/projects/:uuid' }).action).toBe('DELETE /v1/projects/:uuid');
  });
});

describe('results, outcome, errors and summary', () => {
  it('picks the id of what was created', () => {
    expect(pickResultRef({ uuid: 'r1' })).toBe('r1');
    expect(pickResultRef({ data: { id: 5 } })).toBe('5');
    expect(pickResultRef([{ uuid: 'x' }])).toBeNull();
    expect(pickResultRef('ok')).toBeNull();
  });

  it('maps status to outcome', () => {
    expect(outcomeFromStatus(201)).toBe('SUCCESS');
    expect(outcomeFromStatus(401)).toBe('DENIED');
    expect(outcomeFromStatus(403)).toBe('DENIED');
    expect(outcomeFromStatus(400)).toBe('FAILED');
    expect(outcomeFromStatus(500)).toBe('FAILED');
  });

  it('extracts code and message from every exception shape', () => {
    expect(extractError(new ForbiddenException('nope'))).toMatchObject({ errorMessage: 'nope' });
    expect(extractError(new BadRequestException({ message: ['a', 'b'], code: 'X' }))).toEqual({ errorCode: 'X', errorMessage: 'a; b' });
    expect(extractError(new RpcException({ message: 'bad action', code: 'INVALID_ACTION' }))).toEqual({
      errorCode: 'INVALID_ACTION', errorMessage: 'bad action',
    });
    expect(extractError({ name: 'TimeoutError', message: 'Timeout has occurred' })).toEqual({
      errorCode: 'TimeoutError', errorMessage: 'Timeout has occurred',
    });
    expect(extractError('boom').errorMessage).toBe('boom');
    expect(extractError(new Error('x'.repeat(2000))).errorMessage!.length).toBeLessThanOrEqual(1025);
  });

  it('renders summary templates and the default sentence', () => {
    expect(renderSummary('Triggered payout {payload.uuid} ({payload.mode})', { payload: { uuid: 'p1' } }))
      .toBe('Triggered payout p1 (—)');
    expect(defaultSummary({ actionLabel: 'Update beneficiary', entityType: 'beneficiaries', entityId: 'b1', projectName: 'Flood 2026' }))
      .toBe('Update beneficiary · beneficiaries b1 · in Flood 2026');
  });
});

describe('friendly summary features', () => {
  it('takes the first value present in {a|b}', () => {
    expect(renderSummary('x {body.name|params.uuid}', { body: {}, params: { uuid: 'u1' } })).toBe('x u1');
    expect(renderSummary('x {body.name|params.uuid}', { body: { name: 'Sita' }, params: { uuid: 'u1' } })).toBe('x Sita');
    expect(renderSummary('x {a|b}', {})).toBe('x —');
  });

  it('names the actor, with a fallback by type', () => {
    expect(actorDisplayName({ actorName: 'Ram', actorType: 'USER' })).toBe('Ram');
    expect(actorDisplayName({ actorName: null, actorType: 'ANONYMOUS' })).toBe('A user');
    expect(actorDisplayName({ actorName: null, actorType: 'SERVICE' })).toBe('A service');
    expect(actorDisplayName({ actorName: null, actorType: 'APP' })).toBe('An external app');
  });
});

const token = (p: object) => `h.${Buffer.from(JSON.stringify(p)).toString('base64url')}.s`;

describe('actorFromLogin', () => {
  const result = { accessToken: token({ uuid: 'u1', name: 'Sita', roles: ['Admin'], sessionId: 's1' }) };

  it('reads the actor from a login result only', () => {
    expect(actorFromLogin('POST', '/v1/auth/login', result)).toMatchObject({
      actorType: 'USER', actorId: 'u1', actorName: 'Sita', actorRoles: ['Admin'], sessionId: 's1',
    });
    expect(actorFromLogin('POST', '/v1/users', result)).toBeNull();
  });

  it('returns null for anything unreadable', () => {
    for (const bad of [undefined, {}, { accessToken: 'junk' }, { accessToken: 'a.b.c' }, { accessToken: token({}) }]) {
      expect(actorFromLogin('POST', '/v1/auth/login', bad)).toBeNull();
    }
  });
});
