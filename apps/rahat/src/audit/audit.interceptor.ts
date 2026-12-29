// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.
import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, tap } from 'rxjs';
import { AUDIT_ACTION_KEY, AuditActionMeta, SKIP_AUDIT_KEY } from './audit.decorators';
import { actorFromLogin, pickResultRef } from './audit.context';
import { AUDIT_DRAFT, AUDIT_SKIP, AuditRecorder } from './audit.recorder';

/**
 * Records every HTTP call that reaches a handler. Calls rejected by a guard never get here;
 * AuditExceptionFilter records those. Register it with `app.useGlobalInterceptors` in main.ts,
 * after ResponseTransformInterceptor, so it sees the raw handler result. Not APP_INTERCEPTOR:
 * that would also wrap the app's @MessagePattern handlers.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private readonly recorder: AuditRecorder, private readonly reflector: Reflector) { }

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (context.getType() !== 'http') return next.handle();
    const http = context.switchToHttp();
    const req = http.getRequest();
    const res = http.getResponse();

    try {
      const targets = [context.getHandler(), context.getClass()];
      if (this.reflector.getAllAndOverride<boolean>(SKIP_AUDIT_KEY, targets)) req[AUDIT_SKIP] = true;
      if (this.recorder.shouldSkip(req)) return next.handle();
      this.recorder.begin(req, res, {
        controller: context.getClass()?.name,
        handler: context.getHandler()?.name,
        meta: this.reflector.getAllAndOverride<AuditActionMeta>(AUDIT_ACTION_KEY, targets),
      });
    } catch {
      return next.handle(); // auditing must never break the call
    }

    // Many handlers return lazy ClientProxy observables: the result and the error are only
    // known when the observable emits, not when the handler returns.
    return next.handle().pipe(
      tap({
        next: (value) => {
          const draft = req[AUDIT_DRAFT];
          if (draft) draft.actor = actorFromLogin(req.method, req.route?.path, value);
          if (draft && draft.resultRef === null) {
            try {
              draft.resultRef = pickResultRef(value);
            } catch {
              /* ignore */
            }
          }
        },
        error: (err) => this.recorder.setError(req, err),
      })
    );
  }
}
