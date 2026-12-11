"""24/09/2026: mirror CHINH XAC packages/common-guard/src/guards/internal-auth.guard.ts +
permissions.guard.ts phia Node - ml-service KHONG phai Nest service nen khong dung lai duoc
@app/common-guard truc tiep (khac ngon ngu), phai tu viet lai cung logic bang FastAPI dependency.

Bien gioi tin cay: service nay chi dat trong internal-net (khong expose ra host - xem
docker-compose.yml), nhung van bat buoc kiem tra header `x-internal-secret` truoc khi tin BAT KY
header context nao, de phong truong hop 1 client bo qua Gateway va goi thang vao service."""

from dataclasses import dataclass, field
from urllib.parse import unquote

from fastapi import Header, HTTPException, status

from app.config import INTERNAL_SHARED_SECRET

ML_VIEW_PERMISSION = "ml:view"
# 24/10/2026: Face recognition cho cham cong - dung LAI permission attendance:checkin da co
# (khong them permission moi rieng) vi day la hanh dong TU PHUC VU gan lien attendance:checkin
# (dang ky/kiem tra khuon mat CUA CHINH MINH, mirror dung logic "ai co the tu cham cong thi cung
# tu dang ky khuon mat duoc" - khong can tach quyen rieng, dung tinh than toi gian ClaudeRule.md
# muc 8).
ATTENDANCE_CHECKIN_PERMISSION = "attendance:checkin"
# 08/12/2026: pham vi du lieu gan vao VAI TRO (header x-data-scope + x-department-ids do Gateway forward
# tu JWT) - bo cach suy pham vi tu user:manage / user:invite.
DATA_SCOPES = ("organization", "department", "self")


@dataclass
class AuthContext:
    user_id: str
    organization_id: str
    permissions: list[str] = field(default_factory=list)
    # 26/10/2026: doc them x-roles/x-department-id/x-is-super-admin (Gateway da forward san tu JWT)
    # de xac dinh pham vi Manager theo phong ban va chan Super Admin khoi du lieu tenant.
    roles: list[str] = field(default_factory=list)
    department_id: str | None = None
    is_super_admin: bool = False
    # 08/12/2026: pham vi cua vai tro (thieu/sai -> 'self') + cac phong ban trong pham vi (gom phong con).
    role_scope: str = "self"
    department_ids: list[str] = field(default_factory=list)

    @property
    def scope_department_ids(self) -> list[str]:
        """Ban Python cua scopeDepartmentIds() - token cu chua co x-department-ids thi dung phong ban cua minh."""
        if self.department_ids:
            return list(self.department_ids)
        return [self.department_id] if self.department_id else []

    @property
    def data_scope(self) -> str:
        """26/10/2026: ban Python cua resolveDataScope() - 'organization' | 'department' | 'self'.
        08/12/2026: lay tu vai tro (x-data-scope) thay vi suy tu quyen user:manage/user:invite."""
        if self.role_scope == "organization":
            return "organization"
        if self.role_scope == "department" and self.scope_department_ids:
            return "department"
        return "self"


def _parse_list_header(value: str | None) -> list[str]:
    if not value:
        return []
    return [v.strip() for v in value.split(",") if v.strip()]


async def get_auth_context(
    x_internal_secret: str | None = Header(default=None),
    x_user_id: str | None = Header(default=None),
    x_org_id: str | None = Header(default=None),
    x_permissions: str | None = Header(default=None),
    x_roles: str | None = Header(default=None),
    x_department_id: str | None = Header(default=None),
    x_is_super_admin: str | None = Header(default=None),
    x_data_scope: str | None = Header(default=None),
    x_department_ids: str | None = Header(default=None),
) -> AuthContext:
    if not x_internal_secret or x_internal_secret != INTERNAL_SHARED_SECRET:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Thieu hoac sai internal shared-secret - yeu cau phai di qua API Gateway",
        )
    if not x_user_id or not x_org_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Thieu thong tin xac thuc noi bo - yeu cau phai di qua API Gateway",
        )
    return AuthContext(
        user_id=x_user_id,
        organization_id=x_org_id,
        permissions=_parse_list_header(x_permissions),
        # 08/12/2026: Gateway ma hoa tung ten vai tro (ten tu tao co dau) - giai ma lai.
        roles=[unquote(r) for r in _parse_list_header(x_roles)],
        department_id=(x_department_id or "").strip() or None,
        is_super_admin=(x_is_super_admin or "").strip().lower() == "true",
        role_scope=scope if (scope := (x_data_scope or "").strip()) in DATA_SCOPES else "self",
        department_ids=_parse_list_header(x_department_ids),
    )


async def require_internal_secret(x_internal_secret: str | None = Header(default=None)) -> None:
    """11/12/2026: cho endpoint service-goi-service (/api/v1/internal/*) - KHONG co nguoi dung, chi kiem
    tra bi mat noi bo. Gateway khong chuyen tiep tien to nay (chi /api/v1/ml) nen client khong goi duoc."""
    if not x_internal_secret or x_internal_secret != INTERNAL_SHARED_SECRET:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Thieu hoac sai internal shared-secret")


def require_ml_view(ctx: AuthContext) -> None:
    if ML_VIEW_PERMISSION not in ctx.permissions:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Thieu quyen ml:view")


def require_attendance_checkin(ctx: AuthContext) -> None:
    if ATTENDANCE_CHECKIN_PERMISSION not in ctx.permissions:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Thieu quyen attendance:checkin")
