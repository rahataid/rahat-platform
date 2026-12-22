// End-to-end tests of capture: a real Nest HTTP app with the same global pipeline as main.ts
// (ValidationPipe, AuditExceptionFilter, ResponseTransformInterceptor + AuditInterceptor),
// with the Bull queue replaced by a mock.
import { getQueueToken } from '@nestjs/bull';
import {
  Body,
  CanActivate,
  Controller,
  Get,
  HttpCode,
  INestApplication,
  Injectable,
  Param,
  Patch,
  Post,
  UnauthorizedException,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { Test } from '@nestjs/testing';
import { ResponseTransformInterceptor } from '@rahataid/extensions';
import { BQUEUE, MS_ACTIONS } from '@rahataid/sdk';
import { IsString } from 'class-validator';
import { delay, of, throwError } from 'rxjs';
import request from 'supertest';
import { AuditAction, SkipAudit } from './audit.decorators';
import { AuditExceptionFilter } from './audit.exception-filter';
import { AuditInterceptor } from './audit.interceptor';
import { AuditRecorder } from './audit.recorder';
import { AuditRecord } from './audit.types';

class NameDto {
  @IsString()
  name: string;
}

@Injectable()
class FakeAuthGuard implements CanActivate {
  canActivate(ctx: any) {
    const req = ctx.switchToHttp().getRequest();
    if (req.headers.authorization !== 'ok') throw new UnauthorizedException('Login required');
    req.user = { uuid: 'user-1', name: 'Ram', roles: ['Manager'], sessionId: 's1' };
    return true;
  }
}

@Controller('projects')
class FakeProjectController {
  @UseGuards(FakeAuthGuard)
  @Post(':uuid/actions')
  projectActions(@Param('uuid') _uuid: string, @Body() body: any) {
    if (body.action === 'bad.action') {
      throw new RpcException({ message: 'Please provide a valid action!', code: 'INVALID_ACTION' });
    }
    if (body.action === MS_ACTIONS.AAPROJECT.PAYOUT.CREATE) {
      // like ClientProxy.send(): a lazy observable that emits later
      return of({ uuid: 'payout-9', status: 'PENDING' }).pipe(delay(5));
    }
    if (body.action === 'timeout.action') return throwError(() => ({ name: 'TimeoutError', message: 'Timeout has occurred' }));
    return of({ data: [{ uuid: 'x' }], meta: { total: 1 } });
  }
}

@Controller('beneficiaries')
class FakeBeneficiaryController {
  @UseGuards(FakeAuthGuard)
  @Patch(':uuid')
  update(@Param('uuid') uuid: string, @Body() dto: NameDto) {
    return { uuid, ...dto };
  }

  @Post('login')
  @HttpCode(200)
  @AuditAction('auth.login', { label: 'Log in', module: 'Auth' })
  login(@Body() _b: any) {
    return { ok: true };
  }

  @Get('ping')
  @SkipAudit()
  ping() {
    return 'pong';
  }

  @Get()
  list() {
    return [];
  }
}

@Controller('auth')
class FakeAuthsController {
  @Post('login')
  @HttpCode(200)
  loginOtp(@Body() _b: any) {
    const payload = Buffer.from(JSON.stringify({ uuid: 'u1', name: 'Sita' })).toString('base64url');
    return { accessToken: `h.${payload}.s` };
  }

  @UseGuards(FakeAuthGuard)
  @Post('login/password')
  loginPassword(@Body() _b: any) {
    return {};
  }
}

describe('audit capture over HTTP', () => {
  let app: INestApplication;
  const queue = { add: jest.fn() };
  const added = (): AuditRecord[] => queue.add.mock.calls.map((c) => c[0]);
  // records are written when the response closes: give the event loop a moment
  const settle = () => new Promise((r) => setTimeout(r, 30));

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [FakeProjectController, FakeBeneficiaryController, FakeAuthsController],
      providers: [
        AuditRecorder,
        AuditInterceptor,
        AuditExceptionFilter,
        FakeAuthGuard,
        { provide: getQueueToken(BQUEUE.AUDIT), useValue: queue },
      ],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalFilters(app.get(AuditExceptionFilter));
    app.useGlobalInterceptors(new ResponseTransformInterceptor(), app.get(AuditInterceptor));
    app.setGlobalPrefix('v1');
    await app.init();
  });

  afterAll(() => app.close());
  beforeEach(() => {
    queue.add.mockReset();
    queue.add.mockResolvedValue({});
  });

  it('records a project write action once, with readable label, project, entity and result id', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/projects/11111111-1111-1111-1111-111111111111/actions')
      .set('authorization', 'ok')
      .set('x-forwarded-for', '9.9.9.9')
      .send({ action: MS_ACTIONS.AAPROJECT.PAYOUT.CREATE, payload: { type: 'FSP', mode: 'ONLINE', groupId: 'g1', otp: '1234' } });
    expect(res.status).toBe(201);
    expect(res.headers['x-request-id']).toBeTruthy();
    await settle();

    expect(added()).toHaveLength(1);
    const r = added()[0];
    expect(r).toMatchObject({
      requestId: res.headers['x-request-id'],
      actorType: 'USER',
      actorId: 'user-1',
      actorName: 'Ram',
      actorRoles: ['Manager'],
      method: 'POST',
      path: '/v1/projects/:uuid/actions',
      kind: 'WRITE',
      action: 'aa.payout.create',
      actionKey: 'AAPROJECT.PAYOUT.CREATE',
      actionLabel: 'Create',
      module: 'AA · Payout',
      entityType: 'payout',
      entityId: 'payout-9',
      resultRef: 'payout-9',
      projectId: '11111111-1111-1111-1111-111111111111',
      outcome: 'SUCCESS',
      statusCode: 201,
      ip: '9.9.9.9',
    });
    expect(r.body.payload.otp).toBe('***');
    expect(r.summaryTemplate).toContain('{payload.groupId}');
  });

  it('records a read-type project action as READ, without its body', async () => {
    await request(app.getHttpServer())
      .post('/v1/projects/11111111-1111-1111-1111-111111111111/actions')
      .set('authorization', 'ok')
      .send({ action: MS_ACTIONS.AAPROJECT.PAYOUT.GET_PAYOUT_LOGS, payload: { page: 1 } })
      .expect(201);
    await settle();
    expect(added()).toHaveLength(1);
    expect(added()[0]).toMatchObject({ kind: 'READ', outcome: 'SUCCESS', body: null, resultRef: null });
  });

  it('records an INVALID_ACTION once as FAILED with the error code', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/projects/11111111-1111-1111-1111-111111111111/actions')
      .set('authorization', 'ok')
      .send({ action: 'bad.action', payload: {} });
    await settle();
    expect(added()).toHaveLength(1);
    expect(added()[0]).toMatchObject({
      action: 'bad.action',
      outcome: 'FAILED',
      statusCode: res.status,
      errorCode: 'INVALID_ACTION',
      errorMessage: 'Please provide a valid action!',
    });
  });

  it('records an error emitted by a microservice observable', async () => {
    await request(app.getHttpServer())
      .post('/v1/projects/11111111-1111-1111-1111-111111111111/actions')
      .set('authorization', 'ok')
      .send({ action: 'timeout.action', payload: {} });
    await settle();
    expect(added()).toHaveLength(1);
    expect(added()[0]).toMatchObject({ outcome: 'FAILED', errorCode: 'TimeoutError' });
  });

  it('records a guard rejection once as DENIED, with the action from the body', async () => {
    await request(app.getHttpServer())
      .post('/v1/projects/11111111-1111-1111-1111-111111111111/actions')
      .send({ action: MS_ACTIONS.AAPROJECT.PAYOUT.TRIGGER_PAYOUT, payload: { uuid: 'p1', otp: '1' } })
      .expect(401);
    await settle();
    expect(added()).toHaveLength(1);
    expect(added()[0]).toMatchObject({
      actorType: 'ANONYMOUS',
      action: 'aa.payout.triggerPayout',
      actionLabel: 'Trigger payout',
      entityId: 'p1',
      outcome: 'DENIED',
      statusCode: 401,
      errorMessage: 'Login required',
    });
  });

  it('records a ValidationPipe failure once as FAILED, with the body as sent', async () => {
    await request(app.getHttpServer())
      .patch('/v1/beneficiaries/b1')
      .set('authorization', 'ok')
      .send({ name: 42, extra: 'kept' })
      .expect(400);
    await settle();
    expect(added()).toHaveLength(1);
    expect(added()[0]).toMatchObject({
      action: 'FakeBeneficiaryController.update',
      kind: 'WRITE',
      entityType: 'beneficiaries',
      entityId: 'b1',
      outcome: 'FAILED',
      statusCode: 400,
      body: { name: 42, extra: 'kept' },
    });
  });

  it('uses @AuditAction and the final status set by @HttpCode', async () => {
    await request(app.getHttpServer())
      .post('/v1/beneficiaries/login')
      .send({ email: 'a@b.c', password: 'secret' })
      .expect(200);
    await settle();
    expect(added()[0]).toMatchObject({
      action: 'auth.login', actionLabel: 'Log in', module: 'Auth', statusCode: 200,
      body: { email: 'a@b.c', password: '***' },
    });
  });

  it('records a GET as READ, and nothing for @SkipAudit or unmatched routes', async () => {
    await request(app.getHttpServer()).get('/v1/beneficiaries').expect(200);
    await request(app.getHttpServer()).get('/v1/beneficiaries/ping').expect(200);
    await request(app.getHttpServer()).get('/v1/nothing-here').expect(404);
    await settle();
    expect(added()).toHaveLength(1);
    expect(added()[0]).toMatchObject({ kind: 'READ', path: '/v1/beneficiaries' });
  });

  it('records who logged in, without storing the token', async () => {
    const res = await request(app.getHttpServer()).post('/v1/auth/login').send({ challenge: 'c', otp: '1' }).expect(200);
    await settle();
    expect(added()[0]).toMatchObject({
      actorType: 'USER',
      actorId: 'u1',
      actorName: 'Sita',
      summaryTemplate: '{user_name} logged in using OTP',
      outcome: 'SUCCESS',
    });
    expect(res.body.data.accessToken).toBeTruthy();
    expect(JSON.stringify(added()[0])).not.toContain(res.body.data.accessToken);
  });

  it('keeps the attempt wording when a guard rejects a password login', async () => {
    await request(app.getHttpServer()).post('/v1/auth/login/password').send({}).expect(401);
    await settle();
    expect(added()[0]).toMatchObject({ outcome: 'DENIED', attemptTemplate: 'log in using a password' });
  });

  it('keeps an incoming X-Request-Id', async () => {
    await request(app.getHttpServer()).get('/v1/beneficiaries').set('x-request-id', 'req-abc').expect(200);
    await settle();
    expect(added()[0].requestId).toBe('req-abc');
  });

  it('does not affect the response when the queue rejects', async () => {
    queue.add.mockRejectedValue(new Error('redis down'));
    const res = await request(app.getHttpServer())
      .patch('/v1/beneficiaries/b1')
      .set('authorization', 'ok')
      .send({ name: 'Sita' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, data: { uuid: 'b1', name: 'Sita' } });
  });
});
