import { HttpException, Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import {
  CustomerCreatedPayload,
  CustomerPurchaseCreatedPayload,
  CustomerPurchaseDeletedPayload,
  DealDeletedPayload,
  DealStage,
  DealStageChangedPayload,
  DomainEvent,
  EVENT_TYPES,
  PayrollRunLockedPayload,
} from '@app/common-dto';
import { Invoice, InvoiceSource } from '../entities/invoice.entity';
import { Partner, PartnerKind } from '../entities/partner.entity';
import { ChartService } from '../chart/chart.service';
import { InvoicesService } from '../invoices/invoices.service';
import { VouchersService } from '../vouchers/vouchers.service';
import { lastDayOf } from '../periods/periods.service';
import { todayVn } from '../common/ledger-support';
import { payrollEntries } from './payroll-entries';

/** Ngay theo gio Viet Nam: thoi diem ISO (UTC) doi sang GMT+7; chuoi ngay giu nguyen; thieu thi lay hom nay. */
export function toVnDate(value: string | undefined): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}/.test(value)) return todayVn();
  if (!value.includes('T')) return value.slice(0, 10);
  return new Date(Date.parse(value) + 7 * 3600_000).toISOString().slice(0, 10);
}

/**
 * 10/12/2026: chung tu tu dong tu su kien cua service khac. Tat ca vao o trang thai NHAP, nguon != MANUAL, de ke toan
 * duyet (phat hanh hoa don / ghi so) - khong lan voi so lieu nhap tay va khong tu anh huong so sach.
 *  - CRM: khach hang moi -> doi tuong cong no; deal WON -> hoa don nhap (gia tri deal, thue suat mac dinh).
 *  - Kho: giao dich mua hang cua khach -> hoa don nhap; giao dich bi xoa -> xoa hoa don nhap tuong ung.
 *  - Luong: khoa ky luong -> chung tu hach toan luong nhap.
 */
@Injectable()
export class AutoDocumentsService {
  private readonly logger = new Logger(AutoDocumentsService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly chartService: ChartService,
    private readonly invoicesService: InvoicesService,
    private readonly vouchersService: VouchersService,
  ) {}

  async handle(event: DomainEvent): Promise<void> {
    try {
      await this.dispatch(event);
    } catch (err) {
      // Loi nghiep vu (du lieu khong hop le) se lap lai mai neu nem tiep - ghi log va bo qua su kien do.
      if (err instanceof HttpException) {
        this.logger.warn(`Bo qua su kien ${event.eventType} (${event.eventId}): ${JSON.stringify(err.getResponse())}`);
        return;
      }
      throw err;
    }
  }

  private async dispatch(event: DomainEvent): Promise<void> {
    const org = event.organizationId;
    switch (event.eventType) {
      case EVENT_TYPES.CUSTOMER_CREATED: {
        const p = event.payload as unknown as CustomerCreatedPayload;
        await this.dataSource.transaction((m) => this.customerPartner(m, org, p.customerId, p.name));
        return;
      }
      case EVENT_TYPES.DEAL_STAGE_CHANGED: {
        const p = event.payload as unknown as DealStageChangedPayload;
        if (p.toStage !== DealStage.WON || !p.value || p.value <= 0) return;
        await this.draftInvoice(org, 'CRM', p.dealId, p.customerId, p.title || 'Hợp đồng bán hàng', 1, p.value, event.occurredAt);
        return;
      }
      case EVENT_TYPES.DEAL_DELETED:
        await this.dropDraftInvoice(org, 'CRM', (event.payload as unknown as DealDeletedPayload).dealId);
        return;
      // 10/12/2026: giao dich duoc khoi phuc tu thung rac cung lap lai hoa don nhap (idempotent theo nguon).
      case EVENT_TYPES.CUSTOMER_PURCHASE_CREATED:
      case EVENT_TYPES.CUSTOMER_PURCHASE_RESTORED: {
        const p = event.payload as unknown as CustomerPurchaseCreatedPayload;
        if (!p.unitPrice || p.unitPrice <= 0) return;
        await this.draftInvoice(org, 'INVENTORY', p.purchaseId, p.customerId, p.productName || 'Hàng hoá', p.quantity, p.unitPrice, p.purchasedAt);
        return;
      }
      case EVENT_TYPES.CUSTOMER_PURCHASE_DELETED:
        await this.dropDraftInvoice(org, 'INVENTORY', (event.payload as unknown as CustomerPurchaseDeletedPayload).purchaseId);
        return;
      case EVENT_TYPES.PAYROLL_RUN_LOCKED:
        await this.payrollVoucher(org, event.payload as unknown as PayrollRunLockedPayload);
        return;
      default:
        return;
    }
  }

  private async customerPartner(manager: EntityManager, organizationId: string, customerId: string, name?: string): Promise<Partner> {
    const partner = await this.chartService.partnerForExternal(manager, organizationId, PartnerKind.CUSTOMER, customerId, name || `Khách hàng ${customerId.slice(0, 8)}`);
    if (name && partner.name !== name && partner.name.startsWith('Khách hàng ')) {
      partner.name = name;
      await manager.save(partner);
    }
    return partner;
  }

  private async draftInvoice(
    organizationId: string,
    source: InvoiceSource,
    sourceRef: string,
    customerId: string,
    description: string,
    quantity: number,
    unitPrice: number,
    occurredAt: string,
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const partner = await this.customerPartner(manager, organizationId, customerId);
      const settings = await this.chartService.getSettings(organizationId, manager);
      const invoiceDate = toVnDate(occurredAt);
      await this.invoicesService.create(
        organizationId,
        { invoiceDate, partnerId: partner.id, lines: [{ description, quantity, unitPrice, vatRate: settings.defaultVatRate }] },
        null,
        source,
        sourceRef,
        manager,
      );
    });
  }

  /** Chi xoa hoa don con nhap; hoa don da phat hanh thi de ke toan tu huy. */
  private async dropDraftInvoice(organizationId: string, source: InvoiceSource, sourceRef: string): Promise<void> {
    await this.dataSource.getRepository(Invoice).delete({ organizationId, source, sourceRef, status: 'DRAFT' });
  }

  private async payrollVoucher(organizationId: string, payload: PayrollRunLockedPayload): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const settings = await this.chartService.getSettings(organizationId, manager);
      const lines = payrollEntries(payload.components, settings.accountMapping);
      if (lines.length === 0) return;
      const [year, month] = payload.month.split('-');
      await this.vouchersService.createSystemVoucher(manager, organizationId, {
        type: 'GENERAL',
        date: lastDayOf(payload.month),
        description: `Hạch toán lương tháng ${month}/${year} (${payload.employees} nhân viên)`,
        source: 'PAYROLL',
        sourceRef: payload.runId,
        lines,
        createdBy: null,
        post: false,
      });
    });
  }
}
