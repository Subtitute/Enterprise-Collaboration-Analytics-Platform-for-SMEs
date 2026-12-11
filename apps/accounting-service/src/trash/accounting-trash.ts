import { Injectable, OnModuleInit } from '@nestjs/common';
import { TrashService, restoreRows } from '@app/common-guard';
import { Account } from '../entities/account.entity';
import { Invoice } from '../entities/invoice.entity';
import { Voucher } from '../entities/voucher.entity';
import { VoucherLine } from '../entities/voucher-line.entity';

/**
 * 10/12/2026: khoi phuc tu thung rac cua ke toan (giu nguyen id): chung tu nhap nhap tay (kem dong dinh khoan), chung
 * tu tu sinh da "Bo" (tro lai nhap), hoa don nhap, tai khoan tu them. So chung tu/hoa don chi cap khi ghi so/phat hanh
 * nen khoi phuc ban nhap khong lam lech so thu tu.
 */
@Injectable()
export class AccountingTrashHandlers implements OnModuleInit {
  constructor(private readonly trashService: TrashService) {}

  onModuleInit(): void {
    this.trashService.register('voucher', {
      restore: async (manager, item) => {
        const snapshot = item.snapshot as unknown as { voucher: Voucher; lines: VoucherLine[] };
        await restoreRows(manager, Voucher, [snapshot.voucher]);
        await restoreRows(manager, VoucherLine, snapshot.lines);
      },
    });
    this.trashService.register('voucher_dismissed', {
      restore: async (manager, item) => {
        await manager.update(Voucher, { id: item.entityId, organizationId: item.organizationId, status: 'DISMISSED' }, { status: 'DRAFT' });
      },
    });
    this.trashService.register('invoice', {
      restore: async (manager, item) => restoreRows(manager, Invoice, [(item.snapshot as unknown as { invoice: Invoice }).invoice]),
    });
    this.trashService.register('account', {
      restore: async (manager, item) => restoreRows(manager, Account, [(item.snapshot as unknown as { account: Account }).account]),
    });
  }
}
