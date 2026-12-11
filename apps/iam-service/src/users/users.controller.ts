import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { CurrentUser, RequirePermissions } from '@app/common-guard';
import { AuthContext, ERROR_CODES, PaginationQueryDto, PERMISSIONS, resolveDataScope, scopeDepartmentIds } from '@app/common-dto';
import { MAX_AVATAR_SIZE_BYTES, ProfileCaller, UsersService } from './users.service';
import { InviteUserDto } from './dto/invite-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateMyProfileDto } from './dto/update-my-profile.dto';
import { DirectoryQueryDto } from './dto/directory-query.dto';
import { ChangeMyPasswordDto } from './dto/change-my-password.dto';
// 25/07/2026: pipe dung chung validate :id la UUID hop le truoc khi cham toi DB - xem chu thich
// chi tiet trong common/uuid-param.pipe.ts (loi MINOR, review 25/07/2026).
import { uuidParamPipe } from '../common/uuid-param.pipe';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toProfileCaller(caller: AuthContext): ProfileCaller {
  return {
    userId: caller.userId,
    permissions: caller.permissions ?? [],
    departmentId: caller.departmentId ?? null,
    // 08/12/2026: pham vi du lieu gan vao vai tro (JWT) - xem data-scope.ts.
    dataScope: caller.dataScope,
    departmentIds: caller.departmentIds ?? [],
    isSuperAdmin: caller.isSuperAdmin === true,
  };
}

/** 26/10/2026: `:id` cua route avatar nhan uuid HOAC 'me' (Technical_Spec.md muc 27.6). */
function resolveTargetId(id: string, callerId: string): string {
  if (id === 'me') return callerId;
  if (!UUID_RE.test(id)) throw new BadRequestException('ID khong hop le, phai la dinh dang UUID');
  return id;
}

/** Quan tri > Thanh vien - Wireframe.md muc 8. */
@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // 22/07/2026: CO CHU DICH KHONG gan @RequirePermissions(USER_MANAGE) o day, KHAC voi yeu cau
  // ban dau cua review (vi Wireframe.md muc 8 goi day la man hinh Quan tri > Thanh vien). Da kiem
  // tra ky frontend (grep apps/web/src/**) va phat hien GET /users con la nguon du lieu NEN TANG
  // cho apps/web/src/hooks/useOrgUsers.ts (fetchAllUsers()/useOrgUsersQuery()/useUserNameMap()) -
  // dung o RAT NHIEU man hinh KHONG PHAI admin, ma MOI nhan vien da xac thuc deu vao duoc ngay sau
  // khi dang nhap: Dashboard (RecentActivityFeed - route /dashboard, KHONG co requireAdmin trong
  // App.tsx), AssigneePicker/TaskCard/TaskDetailModal (chon/hien ten nguoi phu trach cong viec -
  // can TASK_VIEW/TASK_CREATE, khong can USER_MANAGE), ShareModal (chia se tai lieu - can
  // DOCUMENT_SHARE), va tim kiem tong hop o Topbar (useGlobalSearch). Neu gan USER_MANAGE (chi
  // role Org Admin co, xem DEFAULT_ROLE_PERMISSIONS trong @app/common-dto) thi Manager va Employee
  // - da so nguoi dung thuc te - se bi 403 ngay tren trang Dashboard va hang loat man hinh
  // Du an/Cong viec/Tai lieu co ban, mot regression nghiem trong hon chinh lo hong dang sua. Vi
  // vay ap dung dung nguyen tac da dung cho GET /departments (xem departments.controller.ts): de
  // mo cho moi nguoi dung da xac thuc trong to chuc thay vi gan sai guard chi-quan-tri roi lam vo
  // hieu phan lon ung dung - xem bao cao cuoi cung ve quyet dinh lech khoi yeu cau review ban dau
  // nay va de xuat theo doi (vd tach 1 permission "doc danh ba" rieng, hoac 1 endpoint roster gon
  // hon chi tra id/fullName, thay vi toan bo PublicUser bao gom isActive/roles/departmentId).
  // findOne() (:id) ben duoi van duoc sua dung nhu yeu cau (tu-xem HOAC user:manage) - do moi la
  // hanh vi review thuc su lo ngai ("doc ho so DAY DU cua BAT KY dong nghiep nao qua ID").
  // 26/10/2026: van mo cho moi thanh vien (ly do o tren) nhung ho so DAY DU chi tra trong pham vi
  // nguoi goi (Org Admin: moi nguoi; Manager: phong ban minh; con lai: chinh minh) - xem
  // UsersService.findAll().
  @Get()
  findAll(@CurrentUser('organizationId') organizationId: string, @Query() query: PaginationQueryDto, @CurrentUser() caller: AuthContext) {
    return this.usersService.findAll(organizationId, query, toProfileCaller(caller));
  }

  // 22/07/2026: truoc day endpoint nay cung hoan toan khong co guard - bat ky nhan vien da xac
  // thuc nao (khac phong ban, khac vai tro) deu doc duoc ho so day du cua BAT KY dong nghiep nao
  // chi can biet id, vuot xa y dinh ban dau cua tinh nang Ho so ca nhan (bo sung 22/07/2026, xem
  // Technical_Spec.md changelog "Trang Ho so ca nhan"): "moi thanh vien tu xem duoc CHINH MINH",
  // khong phai "xem duoc BAT KY AI". Khong dung @RequirePermissions don thuan duoc vi can bieu
  // thi dieu kien "id === chinh minh HOAC co quyen user:manage" (OR) - PermissionsGuard
  // (packages/common-guard, ngoai pham vi sua o day) chi ho tro kiem tra AND cac permission khai
  // bao san tren decorator, khong co co che OR voi 1 dieu kien tuy bien nhu "la chinh chu". Vi vay
  // tu kiem tra thu cong trong handler: cho qua neu :id trung voi nguoi goi (tu-xem, dung cho
  // trang Ho so ca nhan) HOAC nguoi goi co quyen user:manage (dung cho Quan tri > Thanh vien xem
  // ho so nguoi khac); nguoc lai 403.
  // 26/10/2026: Danh sach nhan vien (Technical_Spec.md muc 27.6) - khai bao TRUOC ':id' de khong bi
  // uuidParamPipe bat nham. Pham vi kiem tra trong UsersService.directory() (Employee/Super Admin -> 403).
  @Get('directory')
  directory(@CurrentUser() caller: AuthContext, @Query() query: DirectoryQueryDto) {
    return this.usersService.directory(caller.organizationId, toProfileCaller(caller), query);
  }

  // 26/10/2026: chinh chu tu sua so dien thoai (ho ten/ma NV/phong ban do quan tri vien cap nhat).
  @Patch('me')
  updateMe(@CurrentUser() caller: AuthContext, @Body() dto: UpdateMyProfileDto) {
    if (caller.isSuperAdmin) throw new ForbiddenException({ message: 'Khong ap dung cho Super Admin', errorCode: ERROR_CODES.PROFILE_SCOPE_FORBIDDEN });
    return this.usersService.updateMyProfile(caller.organizationId, caller.userId, dto);
  }

  // 26/10/2026: chinh chu tu doi mat khau (thay nut gia lap tren Ho so ca nhan) - thu hoi moi refresh token.
  @Patch('me/password')
  changeMyPassword(@CurrentUser() caller: AuthContext, @Body() dto: ChangeMyPasswordDto) {
    return this.usersService.changeMyPassword(caller.organizationId, caller.userId, dto);
  }

  // 26/10/2026: avatar (bucket iam-avatars) - chinh chu / Org Admin / Manager voi Employee phong minh.
  @Put(':id/avatar')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('avatar', { limits: { fileSize: MAX_AVATAR_SIZE_BYTES } }))
  setAvatar(@CurrentUser() caller: AuthContext, @Param('id') id: string, @UploadedFile() avatar: Express.Multer.File) {
    return this.usersService.setAvatar(caller.organizationId, toProfileCaller(caller), resolveTargetId(id, caller.userId), avatar);
  }

  @Delete(':id/avatar')
  removeAvatar(@CurrentUser() caller: AuthContext, @Param('id') id: string) {
    return this.usersService.removeAvatar(caller.organizationId, toProfileCaller(caller), resolveTargetId(id, caller.userId));
  }

  @Get(':id')
  findOne(
    @CurrentUser() caller: AuthContext,
    // 25/07/2026: them uuidParamPipe() de tra 400 Vietnamese ro rang khi :id sai dinh dang, thay
    // vi de QueryFailedError tho tu Postgres roi xuong 500 chung chung (loi MINOR, review
    // 25/07/2026) - xem chu thich chi tiet trong common/uuid-param.pipe.ts.
    @Param('id', uuidParamPipe()) id: string,
  ) {
    const organizationId = caller.organizationId;
    const isSelf = id === caller.userId;
    const canManageUsers = (caller.permissions ?? []).includes(PERMISSIONS.USER_MANAGE);
    // 08/12/2026: vai tro pham vi toan doanh nghiep (vd Giam doc) cung xem duoc ho so day du.
    const scope = resolveDataScope(caller);
    if (isSelf || canManageUsers || scope === 'organization') return this.usersService.findById(organizationId, id);
    // 26/10/2026: nhanh "cung phong ban" (cao hon Employee, thap hon Org Admin); ngoai phong ban van 403.
    // 08/12/2026: pham vi phong ban theo vai tro, gom ca phong con.
    if (scope === 'department') {
      return this.usersService.findByIdInDepartment(organizationId, id, scopeDepartmentIds(caller));
    }
    throw new ForbiddenException({
      message: 'Ban chi co the xem ho so cua chinh minh',
      errorCode: ERROR_CODES.FORBIDDEN_SELF_PROFILE_ONLY,
    });
  }

  @Post('invite')
  @RequirePermissions(PERMISSIONS.USER_INVITE)
  invite(
    @CurrentUser('organizationId') organizationId: string,
    // 25/07/2026: RBAC bypass CRITICAL - can permissions cua nguoi goi de UsersService.invite()
    // tu quyet dinh co cho phep dto.roleIds duoc ap dung hay khong (chi user:manage moi duoc cap
    // vai tro cho thanh vien moi) - xem chu thich chi tiet trong users.service.ts invite().
    @CurrentUser('permissions') callerPermissions: string[],
    @Body() dto: InviteUserDto,
    // 26/10/2026: Manager moi -> phong ban ep ve phong cua Manager (UsersService.invite()).
    @CurrentUser('departmentId') callerDepartmentId: string | null = null,
    // 08/12/2026: hoac 1 phong con trong pham vi cua ho.
    @CurrentUser('departmentIds') callerDepartmentIds: string[] = [],
  ) {
    return this.usersService.invite(organizationId, dto, callerPermissions ?? [], callerDepartmentId ?? null, callerDepartmentIds ?? []);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.USER_MANAGE)
  update(
    @CurrentUser('organizationId') organizationId: string,
    // 25/07/2026: cung ly do voi invite() o tren - truyen tiep permissions cho lop chan phong thu
    // chieu sau trong UsersService.update() (dto.roleIds).
    @CurrentUser('permissions') callerPermissions: string[],
    // 23/09/2026: nguoi thuc hien - dinh kem vao outbox event USER_DEPARTMENT_CHANGED (khi dto co
    // departmentId) de "Hoat dong gan day" hien thi dung ten thay vi "Mot thanh vien".
    @CurrentUser('userId') actorId: string,
    @Param('id', uuidParamPipe()) id: string,
    @Body() dto: UpdateUserDto,
  ) {
    return this.usersService.update(organizationId, id, dto, callerPermissions ?? [], actorId);
  }

  @Patch(':id/deactivate')
  @RequirePermissions(PERMISSIONS.USER_MANAGE)
  deactivate(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('userId') actorId: string,
    @Param('id', uuidParamPipe()) id: string,
  ) {
    return this.usersService.deactivate(organizationId, id, actorId);
  }

  // 22/07/2026: endpoint moi - truoc day khong co cach nao kich hoat lai 1 tai khoan da bi
  // deactivate() ngoai thao tac tay truc tiep tren DB (Quan tri > Thanh vien chi co nut "Vo hieu
  // hoa", khong co chieu nguoc lai). Cung quyen voi deactivate() (user:manage). Khong phat outbox
  // event - packages/common-dto EVENT_TYPES chua co entry USER_REACTIVATED tuong ung va viec them
  // event type moi + xu ly o 3 service tieu thu (Notification/Analytics/...) nam ngoai pham vi
  // apps/iam-service/src/** cua fix nay (xem bao cao cuoi cung).
  @Patch(':id/reactivate')
  @RequirePermissions(PERMISSIONS.USER_MANAGE)
  reactivate(
    @CurrentUser('organizationId') organizationId: string,
    @Param('id', uuidParamPipe()) id: string,
    // 26/10/2026: nguoi kich hoat lai - dinh kem vao event iam.user.reactivated.
    @CurrentUser('userId') actorId?: string,
  ) {
    return this.usersService.reactivate(organizationId, id, actorId);
  }

  // 25/09/2026: xoa vinh vien - chi cho phep voi tai khoan DA vo hieu hoa (UsersService.remove()
  // tu kiem tra, xem chu thich chi tiet tai do). Cung quyen voi deactivate()/reactivate().
  @Delete(':id')
  @RequirePermissions(PERMISSIONS.USER_MANAGE)
  remove(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('userId') actorId: string,
    @Param('id', uuidParamPipe()) id: string,
  ) {
    return this.usersService.remove(organizationId, id, actorId);
  }
}
