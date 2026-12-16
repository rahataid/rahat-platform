// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.
import { ArgumentsHost, Catch, Injectable } from '@nestjs/common';
import { GlobalCustomExceptionFilter } from '@rahataid/extensions';
import { AuditRecorder } from './audit.recorder';

/**
 * The platform's global exception filter, plus auditing. Guards run before interceptors, so a
 * call rejected for missing login or permission never reaches AuditInterceptor: this filter
 * starts the audit entry for it. For calls the interceptor already started, it only adds the
 * error. The response is produced by GlobalCustomExceptionFilter, unchanged.
 */
@Catch()
@Injectable()
export class AuditExceptionFilter extends GlobalCustomExceptionFilter {
  constructor(private readonly recorder: AuditRecorder) {
    super();
  }

  override catch(exception: any, host: ArgumentsHost) {
    if (host.getType() === 'http') {
      try {
        const http = host.switchToHttp();
        const req = http.getRequest();
        if (!this.recorder.shouldSkip(req)) {
          this.recorder.begin(req, http.getResponse(), null);
          this.recorder.setError(req, exception);
        }
      } catch {
        /* auditing must never change the error response */
      }
    }
    return super.catch(exception, host);
  }
}
