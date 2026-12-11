import { BadRequestException, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { CustomerPurchaseCreatedPayload, EntityRestoredPayload, ERROR_CODES, EVENT_TYPES, StockMovementType } from '@app/common-dto';
import { TrashService, restoreRows } from '@app/common-guard';
import { CustomerPurchase } from '../entities/customer-purchase.entity';
import { Product } from '../entities/product.entity';
import { ProductCategory } from '../entities/product-category.entity';
import { StockMovement } from '../entities/stock-movement.entity';
import { Warehouse } from '../entities/warehouse.entity';
import { WarehouseStock } from '../entities/warehouse-stock.entity';
import { MinioService } from '../minio/minio.service';
import { OutboxService } from '../outbox/outbox.service';
import { StockService } from '../stock/stock.service';

/** 10/12/2026: ban chup kem ton kho va lich su nhap/xuat (bi xoa day chuyen theo san pham/kho). */
export async function snapshotStock(manager: EntityManager, where: { productId?: string; warehouseId?: string; organizationId: string }) {
  return {
    stocks: await manager.find(WarehouseStock, { where }),
    movements: await manager.find(StockMovement, { where }),
  };
}

/**
 * 10/12/2026: khoi phuc san pham, danh muc, kho, giao dich khach mua tu thung rac (giu nguyen id). Giao dich co tru kho
 * thi tru lai ton kho (thieu hang thi bao loi); anh san pham tren MinIO chi xoa khi xoa han.
 */
@Injectable()
export class InventoryTrashHandlers implements OnModuleInit {
  private readonly logger = new Logger(InventoryTrashHandlers.name);

  constructor(
    private readonly trashService: TrashService,
    private readonly outboxService: OutboxService,
    private readonly stockService: StockService,
    private readonly minioService: MinioService,
  ) {}

  onModuleInit(): void {
    this.trashService.register('product', {
      restore: async (manager, item, actorId) => {
        const snapshot = item.snapshot as unknown as { product: Product; stocks: WarehouseStock[]; movements: StockMovement[] };
        await restoreRows(manager, Product, [snapshot.product]);
        await restoreRows(manager, WarehouseStock, snapshot.stocks);
        await restoreRows(manager, StockMovement, snapshot.movements);
        await this.emit(manager, item.organizationId, EVENT_TYPES.PRODUCT_RESTORED, { entityId: snapshot.product.id, actorId, title: snapshot.product.name });
      },
      purge: async (item) => {
        const key = (item.snapshot as unknown as { product?: Product } | null)?.product?.imageObjectKey;
        if (key) await this.minioService.removeObject(key).catch((err) => this.logger.warn(`Khong the xoa anh ${key}: ${err}`));
      },
    });
    this.trashService.register('product_category', {
      restore: async (manager, item) => {
        await restoreRows(manager, ProductCategory, [(item.snapshot as unknown as { category: ProductCategory }).category]);
      },
    });
    this.trashService.register('warehouse', {
      restore: async (manager, item) => {
        const snapshot = item.snapshot as unknown as { warehouse: Warehouse; stocks: WarehouseStock[]; movements: StockMovement[] };
        await restoreRows(manager, Warehouse, [snapshot.warehouse]);
        await restoreRows(manager, WarehouseStock, snapshot.stocks);
        await restoreRows(manager, StockMovement, snapshot.movements);
      },
    });
    this.trashService.register('customer_purchase', {
      restore: async (manager, item, actorId) => {
        const purchase = (item.snapshot as unknown as { purchase: CustomerPurchase }).purchase;
        await restoreRows(manager, CustomerPurchase, [purchase]);
        if (purchase.warehouseId) {
          // Tru lai ton kho nhu luc ban (thieu hang thi StockService nem loi, giao dich khong duoc khoi phuc).
          await this.stockService
            .recordMovementInTransaction(manager, {
              organizationId: item.organizationId,
              actorId,
              warehouseId: purchase.warehouseId,
              productId: purchase.productId,
              type: StockMovementType.ADJUSTMENT,
              quantityDelta: -purchase.quantity,
              note: `Trừ lại tồn kho khi khôi phục giao dịch #${purchase.id}`,
            })
            .catch((err: Error) => {
              throw new BadRequestException({ message: `Không trừ lại được tồn kho: ${err.message}`, errorCode: ERROR_CODES.TRASH_RESTORE_FAILED, errorParams: { detail: 'stock' } });
            });
        }
        const product = await manager.findOne(Product, { where: { id: purchase.productId } });
        const payload: CustomerPurchaseCreatedPayload & EntityRestoredPayload = {
          entityId: purchase.id,
          actorId,
          purchaseId: purchase.id,
          customerId: purchase.customerId,
          productId: purchase.productId,
          categoryId: product?.categoryId ?? '',
          quantity: purchase.quantity,
          unitPrice: purchase.unitPriceAtPurchase,
          purchasedAt: purchase.purchasedAt,
          productName: product?.name,
        };
        await this.emit(manager, item.organizationId, EVENT_TYPES.CUSTOMER_PURCHASE_RESTORED, payload);
      },
    });
  }

  private emit(manager: EntityManager, organizationId: string, eventType: string, payload: object): Promise<void> {
    return this.outboxService.record(manager, { eventType, organizationId, producer: 'inventory-service', payload: payload as Record<string, unknown> });
  }
}
