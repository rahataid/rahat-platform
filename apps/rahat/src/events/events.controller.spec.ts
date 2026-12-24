import { Reflector } from '@nestjs/core';
import { SKIP_AUDIT_KEY } from '../audit/audit.decorators';
import { EventsController } from './events.controller';

describe('EventsController', () => {
  // The SSE stream reconnects all the time; AuditInterceptor must not record it.
  it('is skipped by the audit trail', () => {
    const targets = [EventsController.prototype.events, EventsController];
    expect(new Reflector().getAllAndOverride<boolean>(SKIP_AUDIT_KEY, targets)).toBe(true);
  });
});
