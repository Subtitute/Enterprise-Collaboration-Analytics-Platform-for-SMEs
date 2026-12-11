import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { OrgMember } from './org-member.entity';

/**
 * 17/09/2026: xem chu thich tong quan tai org-member.entity.ts. Duoc KafkaConsumerService goi de (a) duy tri
 * read-model tu USER_REGISTERED/USER_DEACTIVATED, va (b) tra cuu danh sach nguoi nhan khi fan-out 1 thong bao
 * toan to chuc.
 * 10/12/2026: chuyen sang TypeORM/PostgreSQL - updateOne({upsert:true}) cua Mongo thanh UPSERT (ON CONFLICT);
 * truong de undefined thi giu nguyen gia tri cu, giong $set chi tren truong co mat.
 */
@Injectable()
export class OrgMembersService {
  constructor(@InjectRepository(OrgMember) private readonly repo: Repository<OrgMember>) {}

  async markActive(organizationId: string, userId: string, departmentId?: string | null): Promise<void> {
    await this.repo.upsert({ organizationId, userId, isActive: true, departmentId }, ['organizationId', 'userId']);
  }

  async markInactive(organizationId: string, userId: string): Promise<void> {
    await this.repo.upsert({ organizationId, userId, isActive: false }, ['organizationId', 'userId']);
  }

  /**
   * 25/09/2026: xoa han dong khi nhan EVENT_TYPES.USER_DELETED (IAM hard delete tai khoan da vo hieu hoa).
   * Khac markInactive() (chi doi trang thai), user khong con ton tai nen khong giu dong "ma" trong read-model.
   */
  async remove(organizationId: string, userId: string): Promise<void> {
    await this.repo.delete({ organizationId, userId });
  }

  /** 23/09/2026: dong bo tu EVENT_TYPES.USER_DEPARTMENT_CHANGED - xem kafka-consumer.service.ts. */
  async setDepartment(organizationId: string, userId: string, departmentId: string | null): Promise<void> {
    await this.repo.upsert({ organizationId, userId, departmentId }, ['organizationId', 'userId']);
  }

  /** 10/12/2026: thanh vien (phong ban, trang thai) - de tim Quan ly truc tiep cua nguoi gui don. */
  async findMember(organizationId: string, userId: string): Promise<OrgMember | null> {
    return this.repo.findOne({ where: { organizationId, userId } });
  }

  async listActiveUserIds(organizationId: string): Promise<string[]> {
    const rows = await this.repo.find({ select: { userId: true }, where: { organizationId, isActive: true } });
    return rows.map((row) => row.userId);
  }

  /**
   * 23/09/2026: userId active thuoc 1 TAP phong ban - dung boi NotificationsService.resolveVisibleUserIds() de
   * xac dinh pham vi hien thi thong bao cua truong phong.
   */
  async listActiveUserIdsInDepartments(organizationId: string, departmentIds: string[]): Promise<string[]> {
    if (departmentIds.length === 0) return [];
    const rows = await this.repo.find({
      select: { userId: true },
      where: { organizationId, isActive: true, departmentId: In(departmentIds) },
    });
    return rows.map((row) => row.userId);
  }
}
