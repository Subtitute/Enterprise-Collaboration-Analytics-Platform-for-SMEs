import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Account } from '../entities/account.entity';
import { Partner, PartnerKind } from '../entities/partner.entity';
import { TT133_ACCOUNTS } from '../ledger/chart-catalog';
import { ORG, USER, defaultSettings, fakeDataSource, fakeManager, fakeRepo } from '../testing/fakes';
import { ChartService } from './chart.service';

// 11/12/2026: kiem thu danh muc ke toan - nap TT133, them/sua/xoa tai khoan, doi tuong cong no, cau hinh.

const tt133Rows = () =>
  TT133_ACCOUNTS.map((a, i) => ({ id: `a-${i}`, organizationId: ORG, code: a.code, name: a.name, balanceSide: a.balanceSide, tracksPartner: !!a.tracksPartner, isActive: true, isSystem: true }));

function setup({ seeded = true } = {}) {
  const manager = fakeManager();
  const accountRepo = fakeRepo({ exists: jest.fn(async () => seeded), find: jest.fn(async () => tt133Rows()) });
  const partnerRepo = fakeRepo();
  const settingsRepo = fakeRepo();
  const ds = fakeDataSource(manager, { Account: accountRepo, Partner: partnerRepo, AccountingSettings: settingsRepo });
  manager.find.mockImplementation(async () => tt133Rows());
  const trashService = { record: jest.fn(async () => undefined) };
  const service = new ChartService(ds as unknown as DataSource, trashService as never);
  return { manager, ds, service, accountRepo, partnerRepo, settingsRepo, trashService };
}

describe('ChartService', () => {
  describe('ensureDefaults', () => {
    it('nap danh muc TT133 lan dau', async () => {
      const { manager, service } = setup({ seeded: false });
      await service.ensureDefaults(ORG);
      expect(manager.insert).toHaveBeenCalledWith(Account, expect.arrayContaining([expect.objectContaining({ code: '1111', isSystem: true })]));
      expect(manager.query).toHaveBeenCalledWith(expect.stringContaining('accounting_settings'), [ORG]);
    });

    it('bo qua khi giao dich khac vua nap xong', async () => {
      const { manager, service } = setup({ seeded: false });
      manager.exists.mockResolvedValue(true);
      await service.ensureDefaults(ORG);
      expect(manager.insert).not.toHaveBeenCalled();
    });

    it('khong lam gi khi da co danh muc', async () => {
      const { ds, service } = setup();
      await service.ensureDefaults(ORG);
      expect(ds.transaction).not.toHaveBeenCalled();
    });
  });

  it('listAccounts tinh cap, tai khoan cha va kha nang hach toan', async () => {
    const { service } = setup();
    const accounts = await service.listAccounts(ORG);
    expect(accounts.find((a) => a.code === '111')).toMatchObject({ parentCode: null, level: 1, postable: false });
    expect(accounts.find((a) => a.code === '1111')).toMatchObject({ parentCode: '111', level: 2, postable: true });
  });

  it('chartIndex dung manager truyen vao', async () => {
    const { manager, service } = setup();
    const chart = await service.chartIndex(ORG, manager as never);
    expect(chart.isPostable('1111')).toBe(true);
  });

  describe('createAccount', () => {
    it('them tai khoan chi tiet duoi tai khoan cha chua phat sinh', async () => {
      const { manager, service } = setup();
      await service.createAccount(ORG, { code: '11111', name: ' Quỹ phụ ', balanceSide: 'DEBIT' } as never);
      expect(manager.create).toHaveBeenCalledWith(Account, expect.objectContaining({ code: '11111', name: 'Quỹ phụ', tracksPartner: false }));
    });

    it('bao trung so hieu', async () => {
      const { manager, service } = setup();
      manager.exists.mockResolvedValue(true);
      await expect(service.createAccount(ORG, { code: '1111', name: 'x' } as never)).rejects.toBeInstanceOf(ConflictException);
    });

    it('tai khoan chi tiet phai co tai khoan cha', async () => {
      const { service } = setup();
      await expect(service.createAccount(ORG, { code: '9999', name: 'x' } as never)).rejects.toBeInstanceOf(BadRequestException);
    });

    it('khong them tai khoan con khi tai khoan cha da phat sinh', async () => {
      const { manager, service } = setup();
      manager.routes.push(['FROM ledger_entries', [{ '?column?': 1 }]]);
      await expect(service.createAccount(ORG, { code: '11111', name: 'x' } as never)).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('updateAccount', () => {
    const account = () => ({ id: 'a-1', code: '1111', name: 'Tiền mặt', balanceSide: 'DEBIT', tracksPartner: false, isActive: true });

    it('cap nhat cac truong duoc gui', async () => {
      const { manager, service } = setup();
      manager.findOne.mockResolvedValue(account());
      manager.routes.push(['SUM(', [{ net: '0' }]]);
      const saved = await service.updateAccount(ORG, 'a-1', { name: ' Tiền ', balanceSide: 'CREDIT', tracksPartner: true, isActive: false } as never);
      expect(saved).toMatchObject({ name: 'Tiền', balanceSide: 'CREDIT', tracksPartner: true, isActive: false });
    });

    it('khong doi cach theo doi cong no khi da phat sinh', async () => {
      const { manager, service } = setup();
      manager.findOne.mockResolvedValue(account());
      manager.routes.push(['FROM ledger_entries', [{ '?column?': 1 }]]);
      await expect(service.updateAccount(ORG, 'a-1', { tracksPartner: true } as never)).rejects.toBeInstanceOf(ConflictException);
    });

    it('khong ngung dung tai khoan con so du', async () => {
      const { manager, service } = setup();
      manager.findOne.mockResolvedValue(account());
      manager.routes.push(['SUM(', [{ net: '150' }]]);
      await expect(service.updateAccount(ORG, 'a-1', { isActive: false } as never)).rejects.toBeInstanceOf(ConflictException);
    });

    it('bao khong tim thay', async () => {
      const { service } = setup();
      await expect(service.updateAccount(ORG, 'x', {} as never)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('deleteAccount', () => {
    it('xoa tai khoan tu them chua dung va dua vao thung rac', async () => {
      const { manager, service, trashService } = setup();
      manager.findOne.mockResolvedValue({ id: 'a-9', code: '11111', name: 'Quỹ phụ', isSystem: false });
      await service.deleteAccount(ORG, 'a-9', USER);
      expect(trashService.record).toHaveBeenCalledWith(manager, expect.objectContaining({ entityType: 'account', title: '11111 - Quỹ phụ' }));
      expect(manager.delete).toHaveBeenCalledWith(Account, { id: 'a-9' });
    });

    it('khong xoa tai khoan chuan', async () => {
      const { manager, service } = setup();
      manager.findOne.mockResolvedValue({ id: 'a-1', code: '1111', isSystem: true });
      await expect(service.deleteAccount(ORG, 'a-1')).rejects.toBeInstanceOf(ConflictException);
    });

    it('bao khong tim thay', async () => {
      const { service } = setup();
      await expect(service.deleteAccount(ORG, 'x')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('doi tuong cong no', () => {
    it('listPartners tim theo ten, ma, ma so thue', async () => {
      const { partnerRepo, service } = setup();
      await service.listPartners(ORG, { kind: PartnerKind.CUSTOMER, q: ' an ' } as never);
      expect(partnerRepo.find).toHaveBeenCalledWith(expect.objectContaining({ where: expect.arrayContaining([expect.objectContaining({ kind: PartnerKind.CUSTOMER })]) }));
      await service.listPartners(ORG, {} as never);
      expect(partnerRepo.find).toHaveBeenLastCalledWith(expect.objectContaining({ where: { organizationId: ORG } }));
    });

    it('getPartner bao khong tim thay', async () => {
      const { service } = setup();
      await expect(service.getPartner(ORG, 'x')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('createPartner tu sinh ma theo loai', async () => {
      const { manager, service } = setup();
      manager.routes.push(['voucher_sequences', [{ last_no: 3 }]]);
      await service.createPartner(ORG, { name: ' An Gia ', kind: PartnerKind.SUPPLIER, taxCode: ' 0101 ', email: '' } as never);
      expect(manager.create).toHaveBeenCalledWith(Partner, expect.objectContaining({ code: 'NCC0003', name: 'An Gia', taxCode: '0101', email: null, externalRef: null }));
    });

    it('createPartner bao trung ma', async () => {
      const { manager, service } = setup();
      manager.exists.mockResolvedValue(true);
      await expect(service.createPartner(ORG, { code: 'KH01', name: 'x', kind: PartnerKind.CUSTOMER } as never)).rejects.toBeInstanceOf(ConflictException);
    });

    it('updatePartner chi doi truong duoc gui', async () => {
      const { manager, partnerRepo, service } = setup();
      manager.findOne.mockResolvedValue({ id: 'p-1', name: 'Cũ', kind: PartnerKind.CUSTOMER });
      await service.updatePartner(ORG, 'p-1', { name: ' Mới ', kind: PartnerKind.OTHER, taxCode: ' ', address: ' HN ', phone: '09', email: 'a@b.vn', isActive: false } as never);
      expect(partnerRepo.save).toHaveBeenCalledWith(expect.objectContaining({ name: 'Mới', kind: PartnerKind.OTHER, taxCode: null, address: 'HN', isActive: false }));
    });

    it('partnerForExternal dung lai hoac tao moi', async () => {
      const { manager, service } = setup();
      manager.findOne.mockResolvedValueOnce({ id: 'p-1' });
      await expect(service.partnerForExternal(manager as never, ORG, PartnerKind.CUSTOMER, 'c-1', 'An')).resolves.toEqual({ id: 'p-1' });
      manager.routes.push(['voucher_sequences', [{ last_no: 1 }]]);
      await service.partnerForExternal(manager as never, ORG, PartnerKind.EMPLOYEE, 'u-1', '');
      expect(manager.create).toHaveBeenCalledWith(Partner, expect.objectContaining({ code: 'NV0001', name: 'u-1', externalRef: 'u-1' }));
    });
  });

  describe('cau hinh', () => {
    it('getSettings gop anh xa mac dinh', async () => {
      const { manager, service } = setup();
      manager.findOne.mockResolvedValue(defaultSettings({ accountMapping: { cash: '1112' } }));
      const settings = await service.getSettings(ORG);
      expect(settings.accountMapping).toMatchObject({ cash: '1112', bank: '1121' });
    });

    it('updateSettings kiem tra tai khoan anh xa va bo khoa la', async () => {
      const { manager, service, settingsRepo } = setup();
      manager.findOne.mockResolvedValue(defaultSettings());
      await service.updateSettings(ORG, { invoiceSeries: 'AB', accountMapping: { cash: '1112', unknownKey: '1111' } } as never);
      expect(settingsRepo.save).toHaveBeenCalledWith(expect.objectContaining({ invoiceSeries: 'AB', accountMapping: expect.objectContaining({ cash: '1112' }) }));
      expect(settingsRepo.save.mock.calls[0][0].accountMapping).not.toHaveProperty('unknownKey');
    });

    it('updateSettings tu choi tai khoan tong hop', async () => {
      const { manager, service } = setup();
      manager.findOne.mockResolvedValue(defaultSettings());
      await expect(service.updateSettings(ORG, { accountMapping: { cash: '111' } } as never)).rejects.toBeInstanceOf(BadRequestException);
    });

    it('updateSettings khong doi anh xa khi khong gui', async () => {
      const { manager, service, settingsRepo } = setup();
      manager.findOne.mockResolvedValue(defaultSettings());
      await service.updateSettings(ORG, { defaultVatRate: 8 } as never);
      expect(settingsRepo.save).toHaveBeenCalledWith(expect.objectContaining({ defaultVatRate: 8 }));
    });
  });
});
