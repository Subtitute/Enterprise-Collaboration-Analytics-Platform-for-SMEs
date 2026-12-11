import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ERROR_CODES, PaginatedResponse, PaginationQueryDto, paginate } from '@app/common-dto';
import { Organization } from '../entities/organization.entity';
import { User } from '../entities/user.entity';
import { RevocationService } from '../revocation/revocation.service';
import { RolesService } from '../roles/roles.service';

export interface PlatformOrganizationSummary {
  id: string;
  name: string;
  taxCode: string | null;
  isActive: boolean;
  userCount: number;
  createdAt: Date;
}

export interface PlatformStats {
  totalOrganizations: number;
  activeOrganizations: number;
  totalUsers: number;
}

/**
 * 16/09/2026: "Super Admin" (tinh nang moi) - quan ly VONG DOI cac to chuc (tenant) dang ky tren
 * nen tang, KHONG xem/dung duoc du lieu nghiep vu (du an, tai lieu, khach hang, cham cong...) cua
 * bat ky to chuc nao - dung y giu nguyen bien gioi da to chuc/da tenant hien co (moi guard/query
 * nghiep vu van loc theo organizationId cua nguoi goi, xem General_idea.md muc 4). Day la lan DAU
 * TIEN he thong co 1 vai tro nhin xuyen duoc NHIEU to chuc, nhung CHI o pham vi entity Organization
 * trong chinh iam-service - khong lan sang 6 service nghiep vu con lai.
 */
@Injectable()
export class PlatformAdminService {
  constructor(
    @InjectRepository(Organization) private readonly organizationRepo: Repository<Organization>,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    // 10/12/2026: thay RedisService - thu hoi tai khoan ghi vao bang revoked_users.
    private readonly revocationService: RevocationService,
    private readonly rolesService: RolesService,
  ) {}

  async listOrganizations(query: PaginationQueryDto): Promise<PaginatedResponse<PlatformOrganizationSummary>> {
    const { page, limit } = query;
    // isSystem: false - loc bo to chuc "he thong" dung de an cu tai khoan Super Admin (xem
    // Organization.isSystem) - khong phai 1 khach hang/tenant that, khong quan ly qua API nay.
    const [organizations, total] = await this.organizationRepo.findAndCount({
      where: { isSystem: false },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    // So luong to chuc du kien rat nho (quy mo do an tot nghiep, khong phai SaaS nhieu nghin
    // tenant that) - dem userCount tung to chuc 1 truy van la du don gian/de doc, khong can gop
    // thanh 1 subquery phuc tap cho quy mo nay.
    const data = await Promise.all(organizations.map((org) => this.toSummary(org)));
    return paginate(data, total, page, limit);
  }

  async getOrganization(id: string): Promise<PlatformOrganizationSummary> {
    const org = await this.findManagedOrganization(id);
    return this.toSummary(org);
  }

  /**
   * Khoa/mo khoa TOAN BO 1 to chuc - deactivate() chan dang nhap/refresh cua MOI user thuoc to
   * chuc do (xem AuthService.login()/refresh()) VA thu hoi ngay access token dang hieu luc (mirror
   * dung UsersService.deactivate() nhung ap dung cho CA to chuc thay vi 1 user rieng le).
   */
  async setOrganizationActive(id: string, isActive: boolean): Promise<PlatformOrganizationSummary> {
    const org = await this.findManagedOrganization(id);
    org.isActive = isActive;
    // 10/12/2026: khoa to chuc -> thu hoi moi tai khoan trong CUNG giao dich (thay Redis blacklist ghi sau
    // commit, fail-open); mo khoa -> go thu hoi cua cac tai khoan dang hoat dong de dung duoc ngay.
    const saved = await this.organizationRepo.manager.transaction(async (manager) => {
      const updated = await manager.save(org);
      const users = await manager.find(User, {
        where: isActive ? { organizationId: id, isActive: true } : { organizationId: id },
        select: { id: true },
      });
      const userIds = users.map((user) => user.id);
      if (isActive) await this.revocationService.restoreUsers(manager, userIds);
      else await this.revocationService.revokeUsers(manager, userIds);
      return updated;
    });

    return this.toSummary(saved);
  }


  /**
   * 25/09/2026: gian thoat hop le cho tinh huong "chi co 1 Org Admin duy nhat trong to chuc, can
   * cap quyen MOI (vd ml:view, them sau khi vai tro da duoc seed) cho chinh vai tro Org Admin".
   * RolesService.updateRolePermissions() (ROLES_CONTROLLER) chan tu nang quyen bang cach so sanh
   * callerRoleNames voi ten vai tro dang sua - chan dung 1 Org Admin tu sua vai tro CHINH HO dang
   * giu, nhung KHONG co le thoat neu to chuc chi co dung 1 Org Admin (khong "nho quan tri vien
   * khac" duoc, tao them 1 tai khoan Org Admin thu 2 van cung ten vai tro nen van bi chan y het -
   * loi phat hien thuc te sau khi them PERMISSIONS.ML_VIEW, xem RevisionHistory.md).
   *
   * Super Admin KHONG giu vai tro nao trong bat ky to chuc nghiep vu nao (User.roles rong, xem
   * PlatformAdminController) nen goi lai CHINH XAC ham RolesService.updateRolePermissions() voi
   * callerRoleNames=[] - guard tu nang quyen tu nhien khong kich hoat (Super Admin dung la "1 quan
   * tri vien khac" ma thong bao loi cua guard do de cap), khong can nhan ban/bo qua logic nao.
   */
  // 08/12/2026: RolesService kiem tra "dang giu vai tro" theo user_roles - Super Admin khong giu vai tro nao
  // trong to chuc nghiep vu nen van sua duoc (vai tro Quan tri vien thi luon du quyen, khoa sua).
  async updateOrgRolePermissions(organizationId: string, roleId: string, permissionKeys: string[], callerId: string) {
    await this.findManagedOrganization(organizationId);
    return this.rolesService.updateRolePermissions(organizationId, roleId, permissionKeys, callerId);
  }

  async getPlatformStats(): Promise<PlatformStats> {
    const [totalOrganizations, activeOrganizations, totalUsers] = await Promise.all([
      this.organizationRepo.count({ where: { isSystem: false } }),
      this.organizationRepo.count({ where: { isSystem: false, isActive: true } }),
      // isSuperAdmin: false - khong tinh chinh (cac) tai khoan Super Admin vao so lieu "nguoi
      // dung" cua nen tang (ho khong phai nhan su cua bat ky to chuc nghiep vu nao).
      this.userRepo.count({ where: { isSuperAdmin: false } }),
    ]);
    return { totalOrganizations, activeOrganizations, totalUsers };
  }

  private async findManagedOrganization(id: string): Promise<Organization> {
    const org = await this.organizationRepo.findOne({ where: { id, isSystem: false } });
    if (!org) {
      throw new NotFoundException({ message: 'Khong tim thay to chuc', errorCode: ERROR_CODES.ORGANIZATION_NOT_FOUND });
    }
    return org;
  }

  private async toSummary(org: Organization): Promise<PlatformOrganizationSummary> {
    const userCount = await this.userRepo.count({ where: { organizationId: org.id } });
    return {
      id: org.id,
      name: org.name,
      taxCode: org.taxCode ?? null,
      isActive: org.isActive,
      userCount,
      createdAt: org.createdAt,
    };
  }
}
