import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Invoice } from '../entities/invoice.entity';
import { ChartService } from '../chart/chart.service';
import { VouchersService } from '../vouchers/vouchers.service';
import { ORG, USER, defaultSettings, fakeDataSource, fakeManager, fakeQueryBuilder, fakeRepo, tt133Chart } from '../testing/fakes';
import { formatInvoiceNumber, invoiceTotals, lineAmount } from './invoice-math';
import { InvoicesService } from './invoices.service';

// 11/12/2026: kiem thu hoa don ban hang - tinh tien theo nhom thue suat, phat hanh ghi so, huy, tuoi no phai thu.

const line = (quantity: number, unitPrice: number, vatRate: number) => ({ description: ' Hàng ', unit: ' cái ', quantity, unitPrice, vatRate });

function invoice(overrides: Record<string, unknown> = {}) {
  return {
    id: 'i-1',
    organizationId: ORG,
    series: 'HD',
    number: null,
    status: 'DRAFT',
    invoiceDate: '2026-11-10',
    dueDate: null,
    partnerId: 'p-1',
    buyerName: 'An Gia',
    revenueAccount: '5111',
    subtotal: 1000,
    vatAmount: 100,
    total: 1100,
    voucherId: null,
    ...overrides,
  };
}

function setup(paid: Array<{ invoice_id: string; paid: string }> = []) {
  const manager = fakeManager([
    ['SUM(total_amount)', paid],
    ['voucher_sequences', [{ last_no: 12 }]],
  ]);
  const invoiceRepo = fakeRepo();
  const ds = fakeDataSource(manager, { Invoice: invoiceRepo });
  const chartService = {
    getPartner: jest.fn(async () => ({ id: 'p-1', name: 'An Gia', taxCode: '0101', address: 'HN' })),
    getSettings: jest.fn(async () => defaultSettings()),
    chartIndex: jest.fn(async () => tt133Chart()),
  };
  const vouchersService = { createSystemVoucher: jest.fn(async () => ({ id: 'v-1' })), voidInTx: jest.fn(async () => undefined) };
  const trashService = { record: jest.fn(async () => undefined) };
  const service = new InvoicesService(ds as unknown as DataSource, chartService as unknown as ChartService, vouchersService as unknown as VouchersService, trashService as never);
  return { manager, ds, invoiceRepo, service, vouchersService, trashService };
}

describe('invoice-math', () => {
  it('tinh thue theo nhom thue suat sau khi cong thanh tien', () => {
    const totals = invoiceTotals([line(3, 333.33, 10), line(1, 0.5, 10), line(2, 100, 5)] as never);
    expect(totals.byRate).toEqual([
      { vatRate: 5, amount: 200, vat: 10 },
      { vatRate: 10, amount: 1001, vat: 100 },
    ]);
    expect(totals).toMatchObject({ subtotal: 1201, vatAmount: 110, total: 1311 });
  });

  it('lineAmount lam tron toi dong va so hoa don 7 chu so', () => {
    expect(lineAmount({ quantity: 1.5, unitPrice: 3 })).toBe(5);
    expect(formatInvoiceNumber('HD', 12)).toBe('HD-0000012');
    expect(formatInvoiceNumber('HD', null)).toBeNull();
  });
});

describe('InvoicesService', () => {
  it('list gan trang thai thanh toan', async () => {
    const { ds, service } = setup([{ invoice_id: 'i-1', paid: '500' }]);
    const qb = fakeQueryBuilder({
      many: [invoice({ status: 'ISSUED', number: 1 }), invoice({ id: 'i-2', status: 'ISSUED' }), invoice({ id: 'i-3' })],
      total: 3,
    });
    ds.getRepository.mockReturnValue({ createQueryBuilder: () => qb });
    const res = await service.list(ORG, { page: 1, limit: 20, status: 'ISSUED', origin: 'manual', partnerId: 'p-1', from: '2026-01-01', to: '2026-12-31' } as never);
    expect(res.data.map((i) => i.paymentStatus)).toEqual(['PARTIAL', 'UNPAID', null]);
    expect(res.data[0].displayNumber).toBe('HD-0000001');
    await service.list(ORG, { page: 1, limit: 20, origin: 'auto' } as never);
    expect(qb.andWhere).toHaveBeenCalledWith(`i.source <> 'MANUAL'`);
  });

  it('get danh dau da thu du', async () => {
    const { manager, service } = setup([{ invoice_id: 'i-1', paid: '1100' }]);
    manager.findOne.mockResolvedValue(invoice({ status: 'ISSUED' }));
    await expect(service.get(ORG, 'i-1')).resolves.toMatchObject({ paymentStatus: 'PAID', paidAmount: 1100 });
  });

  it('get bao khong tim thay', async () => {
    const { service } = setup();
    await expect(service.get(ORG, 'x')).rejects.toBeInstanceOf(NotFoundException);
  });

  describe('create', () => {
    const dto = { partnerId: 'p-1', invoiceDate: '2026-11-10', note: '  ', lines: [line(2, 500, 10)] };

    it('lap hoa don nhap theo ky hieu cau hinh', async () => {
      const { manager, service } = setup();
      await service.create(ORG, dto as never, USER);
      expect(manager.create).toHaveBeenCalledWith(Invoice, expect.objectContaining({ series: 'HD', revenueAccount: '5111', subtotal: 1000, vatAmount: 100, total: 1100, note: null, status: 'DRAFT', source: 'MANUAL' }));
    });

    it('idempotent theo sourceRef trong giao dich cua noi goi', async () => {
      const { manager, service } = setup();
      manager.findOne.mockResolvedValueOnce({ id: 'old' });
      await expect(service.create(ORG, dto as never, null, 'CRM', 'deal-1', manager as never)).resolves.toEqual({ id: 'old' });
    });

    it('tu choi tai khoan doanh thu khong phai loai 5', async () => {
      const { service } = setup();
      await expect(service.create(ORG, { ...dto, revenueAccount: '1111' } as never, USER)).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('update / remove', () => {
    it('sua hoa don nhap', async () => {
      const { manager, service } = setup();
      manager.findOne.mockResolvedValue(invoice());
      await service.update(ORG, 'i-1', { partnerId: 'p-1', invoiceDate: '2026-11-11', dueDate: '2026-12-11', lines: [line(1, 10, 0)] } as never);
      expect(manager.update).toHaveBeenCalledWith(Invoice, { id: 'i-1' }, expect.objectContaining({ dueDate: '2026-12-11', total: 10 }));
    });

    it('khong sua hoa don da phat hanh', async () => {
      const { manager, service } = setup();
      manager.findOne.mockResolvedValue(invoice({ status: 'ISSUED' }));
      await expect(service.update(ORG, 'i-1', {} as never)).rejects.toBeInstanceOf(ConflictException);
      await expect(service.remove(ORG, 'i-1')).rejects.toBeInstanceOf(ConflictException);
    });

    it('xoa hoa don nhap vao thung rac', async () => {
      const { manager, service, trashService } = setup();
      manager.findOne.mockResolvedValue(invoice());
      await service.remove(ORG, 'i-1', USER);
      expect(trashService.record).toHaveBeenCalledWith(manager, expect.objectContaining({ entityType: 'invoice', title: 'An Gia - 1100' }));
      expect(manager.delete).toHaveBeenCalledWith(Invoice, { id: 'i-1', organizationId: ORG });
    });

    it('bo qua khi hoa don vua bi xoa o giao dich khac', async () => {
      const { manager, service } = setup();
      manager.findOne.mockResolvedValueOnce(invoice()).mockResolvedValueOnce(null);
      await service.remove(ORG, 'i-1');
      expect(manager.delete).not.toHaveBeenCalled();
    });
  });

  describe('issue', () => {
    it('ghi so No 131 / Co doanh thu va thue GTGT', async () => {
      const { manager, service, vouchersService } = setup();
      manager.findOne.mockResolvedValue(invoice());
      await service.issue(ORG, 'i-1', USER);
      expect(vouchersService.createSystemVoucher).toHaveBeenCalledWith(manager, ORG, expect.objectContaining({
        type: 'SALES',
        source: 'INVOICE',
        post: true,
        description: expect.stringContaining('HD-0000012'),
        lines: [expect.objectContaining({ debitAccount: '131', creditAccount: '5111', amount: 1000 }), expect.objectContaining({ creditAccount: '33311', amount: 100 })],
      }));
      expect(manager.update).toHaveBeenCalledWith(Invoice, { id: 'i-1' }, expect.objectContaining({ status: 'ISSUED', number: 12, voucherId: 'v-1' }));
    });

    it('hoa don khong chiu thue chi co mot dong', async () => {
      const { manager, service, vouchersService } = setup();
      manager.findOne.mockResolvedValue(invoice({ vatAmount: 0, total: 1000 }));
      await service.issue(ORG, 'i-1', USER);
      expect((vouchersService.createSystemVoucher.mock.calls[0] as unknown[])[2]).toMatchObject({ lines: [expect.objectContaining({ amount: 1000 })] });
    });

    it('khong phat hanh lai', async () => {
      const { manager, service } = setup();
      manager.findOne.mockResolvedValue(invoice({ status: 'ISSUED' }));
      await expect(service.issue(ORG, 'i-1', USER)).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('cancel', () => {
    it('huy chung tu ban hang roi huy hoa don', async () => {
      const { manager, service, vouchersService } = setup();
      manager.findOne.mockResolvedValue(invoice({ status: 'ISSUED', voucherId: 'v-1' }));
      await service.cancel(ORG, 'i-1', ' sai giá ', USER);
      expect(vouchersService.voidInTx).toHaveBeenCalledWith(manager, ORG, 'v-1', 'Huỷ hoá đơn:  sai giá ', USER, true);
      expect(manager.update).toHaveBeenCalledWith(Invoice, { id: 'i-1' }, expect.objectContaining({ status: 'CANCELLED', cancelReason: 'sai giá' }));
    });

    it('khong huy hoa don nhap hoac da co phieu thu', async () => {
      const { manager, service } = setup([{ invoice_id: 'i-1', paid: '100' }]);
      manager.findOne.mockResolvedValueOnce(invoice());
      await expect(service.cancel(ORG, 'i-1', 'x', USER)).rejects.toBeInstanceOf(ConflictException);
      manager.findOne.mockResolvedValueOnce(invoice({ status: 'ISSUED' }));
      await expect(service.cancel(ORG, 'i-1', 'x', USER)).rejects.toBeInstanceOf(ConflictException);
    });
  });

  it('receivableAging chia nhom theo so ngay qua han', async () => {
    const { invoiceRepo, service } = setup([{ invoice_id: 'a', paid: '100' }]);
    invoiceRepo.find.mockResolvedValue([
      invoice({ id: 'a', number: 1, invoiceDate: '2026-11-30', total: 1100 }),
      invoice({ id: 'b', invoiceDate: '2026-11-01', dueDate: '2026-11-20', total: 200 }),
      invoice({ id: 'c', invoiceDate: '2026-09-15', total: 300 }),
      invoice({ id: 'd', invoiceDate: '2026-10-15', total: 400 }),
      invoice({ id: 'e', invoiceDate: '2026-01-01', total: 500 }),
      invoice({ id: 'f', invoiceDate: '2026-12-30', total: 600 }),
    ]);
    const res = await service.receivableAging(ORG, '2026-11-30');
    expect(res.buckets).toEqual({ current: 1000, d1_30: 200, d31_60: 400, d61_90: 300, over90: 500 });
    expect(res.rows).toHaveLength(5);
    expect(res.rows[0]).toMatchObject({ displayNumber: 'HD-0000001', outstanding: 1000, daysOverdue: 0, bucket: 'current' });
  });
});
