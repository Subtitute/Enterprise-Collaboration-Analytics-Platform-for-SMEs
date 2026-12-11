import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ERROR_CODES, type OptionalModule } from '@app/common-dto';
import { sendErrorResponse } from '../common/send-error-response';
import { matchesPrefix } from './path-match.util';

/**
 * 11/12/2026: thay proxy cho nhom route cua module dang tat trong ECAP_MODULES - container cua module khong
 * chay (compose profile), nen tra ngay 503 kem errorCode + ten module de web/app di dong bao dung ly do.
 */
export function createModuleDisabledHandler(prefixes: string[], module: OptionalModule): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!matchesPrefix(req.path, prefixes)) {
      next();
      return;
    }
    res.setHeader('x-module-disabled', module);
    sendErrorResponse(
      res,
      503,
      'Service Unavailable',
      `Module "${module}" chưa được bật (ECAP_MODULES).`,
      req.originalUrl,
      ERROR_CODES.GATEWAY_MODULE_DISABLED,
      req,
    );
  };
}
