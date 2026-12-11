// 10/12/2026: thung rac dung chung.
import { TrashService } from '@app/common-guard';
import { ConflictException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, ILike } from 'typeorm';
import { ERROR_CODES } from '@app/common-dto';
import { Account } from '../entities/account.entity';
import { AccountingSettings, AccountMapping, DEFAULT_ACCOUNT_MAPPING } from '../entities/accounting-settings.entity';
import { Partner, PartnerKind } from '../entities/partner.entity';
import { TT133_ACCOUNTS, parentCodeOf } from '../ledger/chart-catalog';
import { ChartIndex } from '../ledger/ledger-rules';
import { invalid, nextSequence, notFound } from '../common/ledger-support';
import { CreateAccountDto, CreatePartnerDto, PartnerQueryDto, UpdateAccountDto, UpdatePartnerDto, UpdateSettingsDto } from './dto/chart.dto';

export interface AccountView extends Account {
  parentCode: string | null;
  level: number;
  postable: boolean;
}

const PARTNER_PREFIX: Record<PartnerKind, string> = {
  [PartnerKind.CUSTOMER]: 'KH',
  [PartnerKind.SUPPLIER]: 'NCC',
  [PartnerKind.EMPLOYEE]: 'NV',
  [PartnerKind.OTHER]: 'DT',
};

/**
 * 10/12/2026: danh muc ke toan cua 1 to chuc - he thong tai khoan (nap san TT133 lan dau truy cap), doi tuong cong
 * no va cau hinh. Cac service khac lay ChartIndex qua day de kiem tra dinh khoan.
 */
@Injectable()
export class ChartService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    // 10/12/2026: thung rac - xem trash/accounting-trash.ts.
    private readonly trashService?: TrashService,
  ) {}

  async ensureDefaults(organizationId: string): Promise<void> {
    if (await this.dataSource.getRepository(Account).exists({ where: { organizationId } })) return;
    await this.dataSource.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`accounting-defaults:${organizationId}`]);
      if (await manager.exists(Account, { where: { organizationId } })) return;
      await manager.insert(
        Account,
        TT133_ACCOUNTS.map((a) => ({ organizationId, code: a.code, name: a.name, balanceSide: a.balanceSide, tracksPartner: !!a.tracksPartner, isSystem: true })),
      );
      await manager.query('INSERT INTO accounting_settings (organization_id) VALUES ($1) ON CONFLICT DO NOTHING', [organizationId]);
    });
  }

  async chartIndex(organizationId: string, manager: EntityManager = this.dataSource.manager): Promise<ChartIndex> {
    await this.ensureDefaults(organizationId);
    const accounts = await manager.find(Account, { where: { organizationId } });
    return new ChartIndex(accounts.map((a) => ({ code: a.code, name: a.name, balanceSide: a.balanceSide, tracksPartner: a.tracksPartner, isActive: a.isActive })));
  }

  async listAccounts(organizationId: string): Promise<AccountView[]> {
    await this.ensureDefaults(organizationId);
    const accounts = await this.dataSource.getRepository(Account).find({ where: { organizationId }, order: { code: 'ASC' } });
    const index = new ChartIndex(accounts.map((a) => ({ code: a.code, name: a.name, balanceSide: a.balanceSide, tracksPartner: a.tracksPartner, isActive: a.isActive })));
    const codes = accounts.map((a) => a.code);
    return accounts.map((account) => ({
      ...account,
      parentCode: parentCodeOf(account.code, codes),
      level: codes.filter((c) => c !== account.code && account.code.startsWith(c)).length + 1,
      postable: index.isPostable(account.code),
    }));
  }

  private async hasEntries(manager: EntityManager, organizationId: string, code: string): Promise<boolean> {
    const rows: unknown[] = await manager.query(
      `SELECT 1 FROM ledger_entries WHERE organization_id = $1 AND account_code = $2 LIMIT 1`,
      [organizationId, code],
    );
    return rows.length > 0;
  }

  async createAccount(organizationId: string, dto: CreateAccountDto): Promise<Account> {
    await this.ensureDefaults(organizationId);
    return this.dataSource.transaction(async (manager) => {
      if (await manager.exists(Account, { where: { organizationId, code: dto.code } })) {
        throw new ConflictException({ message: `Tài khoản ${dto.code} đã có`, errorCode: ERROR_CODES.ACCOUNTING_ACCOUNT_CODE_TAKEN });
      }
      const codes = (await manager.find(Account, { where: { organizationId }, select: { code: true } })).map((a) => a.code);
      const parent = parentCodeOf(dto.code, codes);
      if (!parent && dto.code.length > 3) {
        throw invalid(ERROR_CODES.ACCOUNTING_ACCOUNT_INVALID, 'Tài khoản chi tiết phải bắt đầu bằng số hiệu một tài khoản đã có');
      }
      // Tai khoan cha da phat sinh thi khong them tai khoan con (so lieu cu se nam o tai khoan khong con hach toan duoc).
      if (parent && (await this.hasEntries(manager, organizationId, parent))) {
        throw new ConflictException({ message: `Tài khoản ${parent} đã phát sinh, không thêm tài khoản con được`, errorCode: ERROR_CODES.ACCOUNTING_ACCOUNT_IN_USE });
      }
      return manager.save(manager.create(Account, { organizationId, code: dto.code, name: dto.name.trim(), balanceSide: dto.balanceSide, tracksPartner: !!dto.tracksPartner }));
    });
  }

  async updateAccount(organizationId: string, id: string, dto: UpdateAccountDto): Promise<Account> {
    return this.dataSource.transaction(async (manager) => {
      const account = await manager.findOne(Account, { where: { id, organizationId } });
      if (!account) throw notFound(ERROR_CODES.ACCOUNTING_ACCOUNT_NOT_FOUND, 'Không tìm thấy tài khoản');
      if (dto.tracksPartner !== undefined && dto.tracksPartner !== account.tracksPartner && (await this.hasEntries(manager, organizationId, account.code))) {
        throw new ConflictException({ message: 'Tài khoản đã phát sinh, không đổi cách theo dõi công nợ được', errorCode: ERROR_CODES.ACCOUNTING_ACCOUNT_IN_USE });
      }
      if (dto.isActive === false && account.isActive) {
        const [row]: Array<{ net: string | null }> = await manager.query(
          `SELECT SUM(debit - credit) AS net FROM ledger_entries WHERE organization_id = $1 AND account_code = $2`,
          [organizationId, account.code],
        );
        if (Number(row?.net ?? 0) !== 0) {
          throw new ConflictException({ message: 'Tài khoản còn số dư, không ngừng dùng được', errorCode: ERROR_CODES.ACCOUNTING_ACCOUNT_IN_USE });
        }
      }
      if (dto.name !== undefined) account.name = dto.name.trim();
      if (dto.balanceSide !== undefined) account.balanceSide = dto.balanceSide;
      if (dto.tracksPartner !== undefined) account.tracksPartner = dto.tracksPartner;
      if (dto.isActive !== undefined) account.isActive = dto.isActive;
      return manager.save(account);
    });
  }

  async deleteAccount(organizationId: string, id: string, actorId: string | null = null): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const account = await manager.findOne(Account, { where: { id, organizationId } });
      if (!account) throw notFound(ERROR_CODES.ACCOUNTING_ACCOUNT_NOT_FOUND, 'Không tìm thấy tài khoản');
      const used: unknown[] = await manager.query(
        `SELECT 1 FROM voucher_lines l JOIN vouchers v ON v.id = l.voucher_id
         WHERE v.organization_id = $1 AND (l.debit_account = $2 OR l.credit_account = $2) LIMIT 1`,
        [organizationId, account.code],
      );
      if (account.isSystem || used.length > 0 || (await this.hasEntries(manager, organizationId, account.code))) {
        throw new ConflictException({ message: 'Tài khoản thuộc danh mục chuẩn hoặc đã được dùng - chỉ ngừng dùng được', errorCode: ERROR_CODES.ACCOUNTING_ACCOUNT_IN_USE });
      }
      await this.trashService?.record(manager, { organizationId, entityType: 'account', entityId: id, title: `${account.code} - ${account.name}`, snapshot: { account }, deletedBy: actorId });
      await manager.delete(Account, { id });
    });
  }

  // ---------------------------------------------------------------- doi tuong cong no

  async listPartners(organizationId: string, query: PartnerQueryDto): Promise<Partner[]> {
    const base = { organizationId, ...(query.kind ? { kind: query.kind } : {}) };
    const q = query.q?.trim();
    return this.dataSource.getRepository(Partner).find({
      where: q ? [{ ...base, name: ILike(`%${q}%`) }, { ...base, code: ILike(`%${q}%`) }, { ...base, taxCode: ILike(`%${q}%`) }] : base,
      order: { code: 'ASC' },
      take: 500,
    });
  }

  async getPartner(organizationId: string, id: string, manager: EntityManager = this.dataSource.manager): Promise<Partner> {
    const partner = await manager.findOne(Partner, { where: { id, organizationId } });
    if (!partner) throw notFound(ERROR_CODES.ACCOUNTING_PARTNER_NOT_FOUND, 'Không tìm thấy đối tượng công nợ');
    return partner;
  }

  async createPartner(organizationId: string, dto: CreatePartnerDto, externalRef: string | null = null, manager?: EntityManager): Promise<Partner> {
    const run = async (m: EntityManager) => {
      const code = dto.code?.trim() || `${PARTNER_PREFIX[dto.kind]}${String(await nextSequence(m, organizationId, `P-${PARTNER_PREFIX[dto.kind]}`, 0)).padStart(4, '0')}`;
      if (await m.exists(Partner, { where: { organizationId, code } })) {
        throw new ConflictException({ message: `Mã đối tượng ${code} đã có`, errorCode: ERROR_CODES.ACCOUNTING_PARTNER_CODE_TAKEN });
      }
      return m.save(
        m.create(Partner, {
          organizationId,
          code,
          name: dto.name.trim(),
          kind: dto.kind,
          taxCode: dto.taxCode?.trim() || null,
          address: dto.address?.trim() || null,
          phone: dto.phone?.trim() || null,
          email: dto.email?.trim() || null,
          externalRef,
        }),
      );
    };
    return manager ? run(manager) : this.dataSource.transaction(run);
  }

  async updatePartner(organizationId: string, id: string, dto: UpdatePartnerDto): Promise<Partner> {
    const partner = await this.getPartner(organizationId, id);
    if (dto.name !== undefined) partner.name = dto.name.trim();
    if (dto.kind !== undefined) partner.kind = dto.kind;
    if (dto.taxCode !== undefined) partner.taxCode = dto.taxCode.trim() || null;
    if (dto.address !== undefined) partner.address = dto.address.trim() || null;
    if (dto.phone !== undefined) partner.phone = dto.phone.trim() || null;
    if (dto.email !== undefined) partner.email = dto.email.trim() || null;
    if (dto.isActive !== undefined) partner.isActive = dto.isActive;
    return this.dataSource.getRepository(Partner).save(partner);
  }

  /** Tim (hoac tao) doi tuong theo ban ghi goc o service khac - dung cho chung tu tu dong. */
  async partnerForExternal(manager: EntityManager, organizationId: string, kind: PartnerKind, externalRef: string, name: string): Promise<Partner> {
    const existing = await manager.findOne(Partner, { where: { organizationId, kind, externalRef } });
    if (existing) return existing;
    return this.createPartner(organizationId, { name: name || externalRef, kind }, externalRef, manager);
  }

  // ---------------------------------------------------------------- cau hinh

  async getSettings(organizationId: string, manager: EntityManager = this.dataSource.manager): Promise<AccountingSettings> {
    await this.ensureDefaults(organizationId);
    const settings = await manager.findOne(AccountingSettings, { where: { organizationId } });
    return { ...settings!, accountMapping: { ...DEFAULT_ACCOUNT_MAPPING, ...settings!.accountMapping } };
  }

  async updateSettings(organizationId: string, dto: UpdateSettingsDto): Promise<AccountingSettings> {
    const current = await this.getSettings(organizationId);
    let accountMapping: AccountMapping = current.accountMapping;
    if (dto.accountMapping) {
      const chart = await this.chartIndex(organizationId);
      accountMapping = { ...current.accountMapping };
      for (const [key, code] of Object.entries(dto.accountMapping)) {
        if (!(key in DEFAULT_ACCOUNT_MAPPING)) continue;
        if (!chart.isPostable(code)) {
          throw invalid(ERROR_CODES.ACCOUNTING_ACCOUNT_INVALID, `Tài khoản ${code} không hạch toán trực tiếp được`);
        }
        (accountMapping as unknown as Record<string, string>)[key] = code;
      }
    }
    const { accountMapping: _ignored, ...rest } = dto;
    await this.dataSource.getRepository(AccountingSettings).save({ ...current, ...rest, accountMapping, organizationId });
    return this.getSettings(organizationId);
  }
}
