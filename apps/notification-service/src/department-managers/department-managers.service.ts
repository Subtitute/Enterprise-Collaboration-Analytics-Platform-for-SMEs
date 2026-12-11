import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DepartmentManager } from './department-manager.entity';

/**
 * 23/09/2026: xem chu thich tong quan tai department-manager.entity.ts. Duoc KafkaConsumerService goi de duy
 * tri read-model tu EVENT_TYPES.DEPARTMENT_MANAGER_CHANGED, va duoc NotificationsService goi de tra cuu pham
 * vi hien thi thong bao cua 1 truong phong.
 * 10/12/2026: chuyen sang TypeORM/PostgreSQL.
 */
@Injectable()
export class DepartmentManagersService {
  constructor(@InjectRepository(DepartmentManager) private readonly repo: Repository<DepartmentManager>) {}

  /** 10/12/2026: `parentId` undefined = su kien cu khong mang phong cha, giu nguyen gia tri da co. */
  async setManager(organizationId: string, departmentId: string, managerId: string | null, parentId?: string | null): Promise<void> {
    await this.repo.upsert({ organizationId, departmentId, managerId, ...(parentId !== undefined ? { parentId } : {}) }, ['organizationId', 'departmentId']);
  }

  /**
   * 10/12/2026: truong phong tu phong `departmentId` di nguoc len cac phong cha, gan nhat truoc (bo qua phong
   * chua co truong phong). Gioi han do sau de du lieu loi (vong) khong lap vo han.
   */
  async managerChain(organizationId: string, departmentId: string): Promise<string[]> {
    const chain: string[] = [];
    const seen = new Set<string>();
    let current: string | null = departmentId;
    while (current && !seen.has(current) && seen.size < 20) {
      seen.add(current);
      const row: DepartmentManager | null = await this.repo.findOne({ where: { organizationId, departmentId: current } });
      if (!row) break;
      if (row.managerId && !chain.includes(row.managerId)) chain.push(row.managerId);
      current = row.parentId;
    }
    return chain;
  }

  /** Danh sach departmentId ma `managerId` nay dang phu trach, trong 1 to chuc. */
  async listDepartmentIdsManagedBy(organizationId: string, managerId: string): Promise<string[]> {
    const rows = await this.repo.find({ select: { departmentId: true }, where: { organizationId, managerId } });
    return rows.map((row) => row.departmentId);
  }
}
