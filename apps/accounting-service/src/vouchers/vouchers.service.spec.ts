import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Voucher } from '../entities/voucher.entity';
import { VoucherLine } from '../entities/voucher-line.entity';
import { LedgerEntry } from '../entities/ledger-entry.entity';
import { ChartService } from '../chart/chart.service';
import { ORG, USER, FakeManager, fakeDataSource, fakeManager, fakeQueryBuilder, tt133Chart } from '../testing/fakes';
import { VouchersService } from './vouchers.service';

// 11/12/2026: kiem thu chung tu ke toan - ghi so (cap so, sinh so cai), huy, xoa vao thung rac, chung tu he thong.

const receiptLine = { debitAccount: '1111', creditAccount: '131', amount: 1_000_000 };

function draft(overrides: Record<string, unknown> = {}) {
  return {
    id: 'v-1',
    organizationId: ORG,
    type: 'RECEIPT',
    voucherDate: '2026-11-05',
    description: 'Thu tiền khách',
    partnerId: 'p-1',
    source: 'MANUAL',
    status: 'DRAFT',
    lines: [
      { lineNo: 2, debitAccount: '1111', creditAccount: '5111', amount: 200, debitPartnerId: null, creditPartnerId: null },
      { lineNo: 1, ...receiptLine, debitPartnerId: null, creditPartnerId: 'p-1' },
    ],
    ...overrides,
  };
}

function setup(routes: Parameters<typeof fakeManager>[0] = [['voucher_sequences', [{ last_no: 7 }]]]) {
  const manager = fakeManager(routes);
  const ds = fakeDataSource(manager);
  const chartService = { chartIndex: jest.fn(async () => tt133Chart()) };
  const trashService = { record: jest.fn(async () => undefined) };
  const service = new VouchersService(ds as unknown as DataSource, chartService as unknown as ChartService, trashService as never);
  return { manager, ds, service, trashService };
}

const withVoucher = (manager: FakeManager, voucher: Record<string, unknown> | null) => manager.findOne.mockResolvedValue(voucher);

describe('VouchersService', () => {
  describe('list', () => {
    it('ap dung moi bo loc va phan trang', async () => {
      const { ds, service } = setup();
      const qb = fakeQueryBuilder({ many: [{ id: 'v-1' }], total: 1 });
      ds.getRepository.mockReturnValue({ createQueryBuilder: () => qb });
      const res = await service.list(ORG, { page: 2, limit: 10, status: 'POSTED', type: 'RECEIPT', origin: 'manual', from: '2026-01-01', to: '2026-12-31', q: ' 50%_ ' } as never);
      expect(qb.andWhere).toHaveBeenCalledTimes(6);
      expect(qb.skip).toHaveBeenCalledWith(10);
      expect(res.data).toHaveLength(1);
    });

    it('loc chung tu tu dong', async () => {
      const { ds, service } = setup();
      const qb = fakeQueryBuilder();
      ds.getRepository.mockReturnValue({ createQueryBuilder: () => qb });
      await service.list(ORG, { page: 1, limit: 20, origin: 'auto' } as never);
      expect(qb.andWhere).toHaveBeenCalledWith(`v.source <> 'MANUAL'`);
    });
  });

  describe('get', () => {
    it('sap xep dong theo so thu tu', async () => {
      const { manager, service } = setup();
      withVoucher(manager, draft());
      const v = await service.get(ORG, 'v-1');
      expect(v.lines.map((l) => l.lineNo)).toEqual([1, 2]);
    });

    it('bao loi khi khong tim thay', async () => {
      const { service } = setup();
      await expect(service.get(ORG, 'x')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('create', () => {
    it('luu nhap va ghi so ngay khi post = true', async () => {
      const { manager, service } = setup();
      manager.count.mockResolvedValue(1);
      withVoucher(manager, draft({ id: 'saved-id' }));
      await service.create(ORG, { type: 'RECEIPT', date: '2026-11-05', description: '  Thu tiền  ', partnerId: 'p-1', lines: [receiptLine], post: true } as never, USER);
      expect(manager.create).toHaveBeenCalledWith(Voucher, expect.objectContaining({ description: 'Thu tiền', source: 'MANUAL', status: 'DRAFT', totalAmount: 1_000_000 }));
      expect(manager.insert).toHaveBeenCalledWith(LedgerEntry, expect.arrayContaining([expect.objectContaining({ accountCode: '1111', debit: 1_000_000, kind: 'NORMAL' })]));
      expect(manager.update).toHaveBeenCalledWith(Voucher, { id: 'saved-id' }, expect.objectContaining({ status: 'POSTED', number: 'PT2026-0007', postedBy: USER }));
    });

    it('tu choi dinh khoan sai loai chung tu', async () => {
      const { service } = setup();
      const dto = { type: 'RECEIPT', date: '2026-11-05', description: 'x', lines: [{ debitAccount: '6422', creditAccount: '1111', amount: 10 }] };
      await expect(service.create(ORG, dto as never, USER)).rejects.toBeInstanceOf(BadRequestException);
    });

    it('tu choi doi tuong cong no khong thuoc to chuc', async () => {
      const { manager, service } = setup();
      manager.count.mockResolvedValue(0);
      const dto = { type: 'RECEIPT', date: '2026-11-05', description: 'x', partnerId: 'p-9', lines: [receiptLine] };
      await expect(service.create(ORG, dto as never, USER)).rejects.toThrow(BadRequestException);
    });

    it('tu choi hoa don chua phat hanh', async () => {
      const { manager, service } = setup([['FROM invoices', []]]);
      manager.count.mockResolvedValue(1);
      const dto = { type: 'RECEIPT', date: '2026-11-05', description: 'x', partnerId: 'p-1', invoiceId: 'inv-1', lines: [receiptLine] };
      await expect(service.create(ORG, dto as never, USER)).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('update', () => {
    it('thay dong dinh khoan cua chung tu nhap', async () => {
      const { manager, service } = setup([['FROM invoices', [{ '?column?': 1 }]]]);
      manager.count.mockResolvedValue(1);
      withVoucher(manager, draft());
      await service.update(ORG, 'v-1', { type: 'RECEIPT', date: '2026-11-06', description: ' Sửa ', partnerId: 'p-1', invoiceId: 'inv-1', lines: [receiptLine] } as never, USER);
      expect(manager.delete).toHaveBeenCalledWith(VoucherLine, { voucherId: 'v-1' });
      expect(manager.insert).toHaveBeenCalledWith(VoucherLine, [expect.objectContaining({ voucherId: 'v-1', lineNo: 1 })]);
    });

    it('khong sua chung tu da ghi so', async () => {
      const { manager, service } = setup();
      withVoucher(manager, draft({ status: 'POSTED' }));
      await expect(service.update(ORG, 'v-1', { type: 'RECEIPT', lines: [] } as never, USER)).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('post', () => {
    it('chan ghi so vao ky da khoa', async () => {
      const { manager, service } = setup([['fiscal_periods', [{ '?column?': 1 }]]]);
      manager.count.mockResolvedValue(1);
      withVoucher(manager, draft());
      await expect(service.post(ORG, 'v-1', USER)).rejects.toMatchObject({ response: expect.objectContaining({ errorCode: expect.stringContaining('PERIOD_CLOSED') }) });
    });

    it('but toan ket chuyen ghi kind CLOSING', async () => {
      const { manager, service } = setup();
      withVoucher(manager, draft({ type: 'CLOSING', partnerId: null, lines: [{ lineNo: 1, debitAccount: '5111', creditAccount: '911', amount: 5 }] }));
      await service.post(ORG, 'v-1', USER);
      expect(manager.insert).toHaveBeenCalledWith(LedgerEntry, expect.arrayContaining([expect.objectContaining({ kind: 'CLOSING' })]));
      expect(manager.update).toHaveBeenCalledWith(Voucher, { id: 'v-1' }, expect.objectContaining({ number: 'KC2026-0007' }));
    });

    it('khong ghi so lai chung tu da ghi', async () => {
      const { manager, service } = setup();
      withVoucher(manager, draft({ status: 'POSTED' }));
      await expect(service.post(ORG, 'v-1', USER)).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('voidVoucher', () => {
    it('xoa dong so cai va chuyen VOID', async () => {
      const { manager, service } = setup();
      withVoucher(manager, draft({ status: 'POSTED' }));
      await service.voidVoucher(ORG, 'v-1', '  nhầm  ', USER);
      expect(manager.delete).toHaveBeenCalledWith(LedgerEntry, { voucherId: 'v-1' });
      expect(manager.update).toHaveBeenCalledWith(Voucher, { id: 'v-1' }, expect.objectContaining({ status: 'VOID', voidReason: 'nhầm' }));
    });

    it.each([
      ['chua ghi so', { status: 'DRAFT' }, ConflictException],
      ['ket chuyen', { status: 'POSTED', type: 'CLOSING' }, BadRequestException],
      ['cua hoa don', { status: 'POSTED', source: 'INVOICE' }, BadRequestException],
    ])('tu choi huy chung tu %s', async (_name, overrides, error) => {
      const { manager, service } = setup();
      withVoucher(manager, draft(overrides));
      await expect(service.voidVoucher(ORG, 'v-1', 'x', USER)).rejects.toBeInstanceOf(error);
    });

    it('mo lai ky duoc huy but toan ket chuyen', async () => {
      const { manager, service } = setup();
      withVoucher(manager, draft({ status: 'POSTED', type: 'CLOSING' }));
      await service.voidInTx(manager as never, ORG, 'v-1', 'mở lại kỳ', USER, true);
      expect(manager.update).toHaveBeenCalledWith(Voucher, { id: 'v-1' }, expect.objectContaining({ status: 'VOID' }));
    });
  });

  describe('remove', () => {
    it('chung tu nhap tay vao thung rac kem dong roi bi xoa', async () => {
      const { manager, service, trashService } = setup();
      withVoucher(manager, draft());
      await service.remove(ORG, 'v-1', USER);
      expect(trashService.record).toHaveBeenCalledWith(manager, expect.objectContaining({ entityType: 'voucher', snapshot: expect.objectContaining({ lines: expect.any(Array) }) }));
      expect(manager.delete).toHaveBeenCalledWith(Voucher, { id: 'v-1' });
    });

    it('chung tu tu dong chuyen DISMISSED', async () => {
      const { manager, service, trashService } = setup();
      withVoucher(manager, draft({ source: 'CRM', description: '' }));
      await service.remove(ORG, 'v-1');
      expect(trashService.record).toHaveBeenCalledWith(manager, expect.objectContaining({ entityType: 'voucher_dismissed', title: 'RECEIPT' }));
      expect(manager.update).toHaveBeenCalledWith(Voucher, { id: 'v-1' }, { status: 'DISMISSED' });
    });

    it('khong xoa chung tu da ghi so', async () => {
      const { manager, service } = setup();
      withVoucher(manager, draft({ status: 'POSTED' }));
      await expect(service.remove(ORG, 'v-1')).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('createSystemVoucher', () => {
    const input = { type: 'GENERAL' as const, date: '2026-11-30', description: 'Lương tháng 11', source: 'PAYROLL' as const, sourceRef: 'run-1', lines: [{ debitAccount: '6422', creditAccount: '334', amount: 10 }], post: false };

    it('tra ve chung tu da co theo (source, sourceRef)', async () => {
      const { manager, service } = setup();
      manager.findOne.mockResolvedValueOnce({ id: 'existing' });
      await expect(service.createSystemVoucher(manager as never, ORG, input)).resolves.toEqual({ id: 'existing' });
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('tao nhap va ghi so khi post = true', async () => {
      const { manager, service } = setup();
      manager.findOne.mockResolvedValue(draft({ id: 'saved-id', type: 'GENERAL', partnerId: null, lines: [{ lineNo: 1, ...input.lines[0] }] }));
      const v = await service.createSystemVoucher(manager as never, ORG, { ...input, sourceRef: null, post: true, createdBy: USER });
      expect(v.id).toBe('saved-id');
      expect(manager.update).toHaveBeenCalledWith(Voucher, { id: 'saved-id' }, expect.objectContaining({ number: 'NVK2026-0007' }));
    });
  });
});
