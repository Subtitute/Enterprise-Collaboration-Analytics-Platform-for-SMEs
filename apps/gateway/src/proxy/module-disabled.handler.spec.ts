import type { Request, Response } from 'express';
import { createModuleDisabledHandler } from './module-disabled.handler';

/** 11/12/2026: route cua module tat tra 503, route khac di tiep. */
describe('createModuleDisabledHandler', () => {
  function run(path: string) {
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn(), setHeader: jest.fn() } as unknown as Response;
    const next = jest.fn();
    const req = { path, originalUrl: path, headers: {} } as unknown as Request;
    createModuleDisabledHandler(['/api/v1/customers', '/api/v1/deals'], 'crm')(req, res, next);
    return { res, next };
  }

  it('tra 503 GATEWAY_MODULE_DISABLED cho route cua module tat', () => {
    const { res, next } = run('/api/v1/deals/123');
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.setHeader).toHaveBeenCalledWith('x-module-disabled', 'crm');
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ errorCode: 'GATEWAY_MODULE_DISABLED' }));
  });

  it('bo qua route khong thuoc module (ke ca prefix gan giong)', () => {
    expect(run('/api/v1/customer-purchases').next).toHaveBeenCalled();
    expect(run('/api/v1/projects').next).toHaveBeenCalled();
  });
});
