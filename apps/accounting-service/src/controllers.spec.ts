import { BadRequestException } from '@nestjs/common';
import { BankController } from './bank/bank.controller';
import { ChartController } from './chart/chart.controller';
import { HealthController } from './health/health.controller';
import { InvoicesController } from './invoices/invoices.controller';
import { PeriodsController } from './periods/periods.controller';
import { ReportsController } from './reports/reports.controller';
import { VouchersController } from './vouchers/vouchers.controller';
import { autoMock } from './testing/fakes';

// 11/12/2026: controller ke toan chi chuyen tiep sang service (to chuc lay tu token) - kiem moi route goi dung service.

type AnyController = Record<string, (...args: unknown[]) => unknown>;
const CONTROLLERS = [BankController, ChartController, InvoicesController, PeriodsController, ReportsController, VouchersController] as const;
// Gia tri dung cho moi tham so: chuoi ky hop le (YYYY-MM); truy cap thuoc tinh dto/query tren chuoi tra ve undefined.
const ARG = '2026-11';

describe('controller ke toan', () => {
  describe.each(CONTROLLERS.map((c) => [c.name, c] as const))('%s', (_name, Controller) => {
    const methods = Object.getOwnPropertyNames(Controller.prototype).filter((m) => m !== 'constructor');

    it.each(methods)('%s chuyen tiep sang service', async (method) => {
      const service = autoMock();
      const controller = new (Controller as unknown as new (s: unknown) => AnyController)(service);
      const result = await controller[method](ARG, ARG, ARG, ARG, ARG);
      const called = Object.values(service).filter((fn) => fn.mock.calls.length > 0);
      expect(called).toHaveLength(1);
      expect(called[0].mock.calls[0][0]).toBe(ARG);
      expect(result).toBeDefined();
    });
  });

  it('PeriodsController tu choi ky sai dinh dang', () => {
    const controller = new PeriodsController(autoMock() as never);
    expect(() => controller.close('org-1', 'user-1', '2026-13')).toThrow(BadRequestException);
    expect(() => controller.reopen('org-1', 'user-1', '11/2026')).toThrow(BadRequestException);
  });

  it('HealthController kiem tra ket noi CSDL', async () => {
    const health = { check: jest.fn(async (checks: Array<() => Promise<unknown>>) => Promise.all(checks.map((c) => c()))) };
    const db = { pingCheck: jest.fn(async () => ({ database: { status: 'up' } })) };
    const controller = new HealthController(health as never, db as never);
    await expect(controller.check()).resolves.toEqual([{ database: { status: 'up' } }]);
    expect(db.pingCheck).toHaveBeenCalledWith('database');
  });
});
