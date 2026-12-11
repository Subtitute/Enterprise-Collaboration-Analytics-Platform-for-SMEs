import { BadRequestException, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DealStage, EVENT_TYPES } from '@app/common-dto';
import { ChartService } from '../chart/chart.service';
import { InvoicesService } from '../invoices/invoices.service';
import { VouchersService } from '../vouchers/vouchers.service';
import { ORG, defaultSettings, fakeDataSource, fakeManager, fakeRepo } from '../testing/fakes';
import { AutoDocumentsService, toVnDate } from './auto-documents.service';

// 11/12/2026: kiem thu chung tu tu dong tu su kien CRM, kho, luong - tat ca vao trang thai nhap.

const event = (eventType: string, payload: Record<string, unknown>) =>
  ({ eventId: 'e-1', eventType, organizationId: ORG, occurredAt: '2026-11-30T18:00:00.000Z', payload }) as never;

function setup() {
  const manager = fakeManager();
  const invoiceRepo = fakeRepo();
  const ds = fakeDataSource(manager, { Invoice: invoiceRepo });
  const chartService = {
    partnerForExternal: jest.fn(async () => ({ id: 'p-1', name: 'Khách hàng c-123456' })),
    getSettings: jest.fn(async () => defaultSettings({ defaultVatRate: 8 })),
  };
  const invoicesService = { create: jest.fn(async () => ({ id: 'i-1' })) };
  const vouchersService = { createSystemVoucher: jest.fn(async () => ({ id: 'v-1' })) };
  const service = new AutoDocumentsService(
    ds as unknown as DataSource,
    chartService as unknown as ChartService,
    invoicesService as unknown as InvoicesService,
    vouchersService as unknown as VouchersService,
  );
  return { manager, invoiceRepo, chartService, invoicesService, vouchersService, service };
}

beforeAll(() => jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined));

describe('toVnDate', () => {
  it('doi thoi diem UTC sang ngay GMT+7, giu chuoi ngay, thieu thi lay hom nay', () => {
    expect(toVnDate('2026-11-30T18:00:00.000Z')).toBe('2026-12-01');
    expect(toVnDate('2026-11-30')).toBe('2026-11-30');
    expect(toVnDate(undefined)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(toVnDate('hôm qua')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('AutoDocumentsService', () => {
  it('khach hang moi -> doi tuong cong no, doi ten tam', async () => {
    const { manager, chartService, service } = setup();
    await service.handle(event(EVENT_TYPES.CUSTOMER_CREATED, { customerId: 'c-1234567890', name: 'An Gia' }));
    expect(chartService.partnerForExternal).toHaveBeenCalledWith(manager, ORG, 'CUSTOMER', 'c-1234567890', 'An Gia');
    expect(manager.save).toHaveBeenCalledWith(expect.objectContaining({ name: 'An Gia' }));
  });

  it('khach hang khong ten dung ten tam, khong luu lai', async () => {
    const { manager, chartService, service } = setup();
    await service.handle(event(EVENT_TYPES.CUSTOMER_CREATED, { customerId: 'c-1234567890' }));
    expect(chartService.partnerForExternal).toHaveBeenCalledWith(manager, ORG, 'CUSTOMER', 'c-1234567890', 'Khách hàng c-123456');
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('deal WON -> hoa don nhap theo thue suat mac dinh', async () => {
    const { manager, invoicesService, service } = setup();
    await service.handle(event(EVENT_TYPES.DEAL_STAGE_CHANGED, { dealId: 'd-1', customerId: 'c-1', title: '', value: 5_000_000, toStage: DealStage.WON }));
    expect(invoicesService.create).toHaveBeenCalledWith(
      ORG,
      { invoiceDate: '2026-12-01', partnerId: 'p-1', lines: [{ description: 'Hợp đồng bán hàng', quantity: 1, unitPrice: 5_000_000, vatRate: 8 }] },
      null,
      'CRM',
      'd-1',
      manager,
    );
  });

  it.each([
    ['deal chua WON', EVENT_TYPES.DEAL_STAGE_CHANGED, { dealId: 'd-1', value: 10, toStage: DealStage.PROPOSAL }],
    ['deal WON khong gia tri', EVENT_TYPES.DEAL_STAGE_CHANGED, { dealId: 'd-1', value: 0, toStage: DealStage.WON }],
    ['mua hang khong don gia', EVENT_TYPES.CUSTOMER_PURCHASE_CREATED, { purchaseId: 'pu-1', unitPrice: 0 }],
    ['su kien khac', 'SOMETHING_ELSE', {}],
  ])('bo qua %s', async (_name, type, payload) => {
    const { invoicesService, vouchersService, invoiceRepo, service } = setup();
    await service.handle(event(type, payload));
    expect(invoicesService.create).not.toHaveBeenCalled();
    expect(vouchersService.createSystemVoucher).not.toHaveBeenCalled();
    expect(invoiceRepo.delete).not.toHaveBeenCalled();
  });

  it('mua hang / khoi phuc giao dich -> hoa don nhap nguon kho', async () => {
    const { invoicesService, service } = setup();
    await service.handle(event(EVENT_TYPES.CUSTOMER_PURCHASE_RESTORED, { purchaseId: 'pu-1', customerId: 'c-1', productName: '', quantity: 3, unitPrice: 20_000, purchasedAt: '2026-11-15' }));
    expect(invoicesService.create).toHaveBeenCalledWith(
      ORG,
      expect.objectContaining({ invoiceDate: '2026-11-15', lines: [expect.objectContaining({ description: 'Hàng hoá', quantity: 3 })] }),
      null,
      'INVENTORY',
      'pu-1',
      expect.anything(),
    );
  });

  it('xoa deal / giao dich -> xoa hoa don con nhap', async () => {
    const { invoiceRepo, service } = setup();
    await service.handle(event(EVENT_TYPES.DEAL_DELETED, { dealId: 'd-1' }));
    await service.handle(event(EVENT_TYPES.CUSTOMER_PURCHASE_DELETED, { purchaseId: 'pu-1' }));
    expect(invoiceRepo.delete).toHaveBeenCalledWith({ organizationId: ORG, source: 'CRM', sourceRef: 'd-1', status: 'DRAFT' });
    expect(invoiceRepo.delete).toHaveBeenCalledWith({ organizationId: ORG, source: 'INVENTORY', sourceRef: 'pu-1', status: 'DRAFT' });
  });

  it('khoa ky luong -> chung tu hach toan luong nhap', async () => {
    const { vouchersService, service } = setup();
    const components = [{ code: 'LUONG_THOI_GIAN', name: 'Lương', kind: 'EARNING', amount: 30_000_000 }];
    await service.handle(event(EVENT_TYPES.PAYROLL_RUN_LOCKED, { runId: 'run-1', month: '2026-11', employees: 3, components }));
    expect(vouchersService.createSystemVoucher).toHaveBeenCalledWith(expect.anything(), ORG, expect.objectContaining({
      type: 'GENERAL',
      date: '2026-11-30',
      description: 'Hạch toán lương tháng 11/2026 (3 nhân viên)',
      source: 'PAYROLL',
      sourceRef: 'run-1',
      post: false,
    }));
  });

  it('ky luong khong co so lieu thi khong lap chung tu', async () => {
    const { vouchersService, service } = setup();
    await service.handle(event(EVENT_TYPES.PAYROLL_RUN_LOCKED, { runId: 'run-1', month: '2026-11', employees: 0, components: [] }));
    expect(vouchersService.createSystemVoucher).not.toHaveBeenCalled();
  });

  it('loi nghiep vu bi bo qua, loi khac nem tiep de consumer xu ly', async () => {
    const { invoicesService, service } = setup();
    const won = event(EVENT_TYPES.DEAL_STAGE_CHANGED, { dealId: 'd-1', customerId: 'c-1', title: 'HĐ', value: 1, toStage: DealStage.WON });
    invoicesService.create.mockRejectedValueOnce(new BadRequestException('sai'));
    await expect(service.handle(won)).resolves.toBeUndefined();
    invoicesService.create.mockRejectedValueOnce(new Error('db down'));
    await expect(service.handle(won)).rejects.toThrow('db down');
  });
});
