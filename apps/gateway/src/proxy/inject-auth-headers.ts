import type { ClientRequest, IncomingMessage } from 'http';
import { Logger } from '@nestjs/common';
import {
  CORRELATION_ID_HEADER,
  DEV_FALLBACK_INTERNAL_SHARED_SECRET,
  INTERNAL_AUTH_HEADERS,
  INTERNAL_SHARED_SECRET_HEADER,
  type JwtAccessPayload,
} from '@app/common-dto';

type RequestWithUser = IncomingMessage & { user?: JwtAccessPayload };

// 22/07/2026: hang so header/fallback truoc day khai bao rieng tai day (trung lap y het voi
// packages/common-guard/src/guards/internal-auth.guard.ts) nay gop vao @app/common-dto - xem
// packages/common-dto/src/constants/internal-shared-secret.constant.ts.

const logger = new Logger('InjectAuthHeaders');

/**
 * Xac dinh gia tri bi mat noi bo Gateway se dong dau len moi request proxy - phat hien qua
 * code review toan du an (22/07/2026): truoc day dung
 * `process.env.INTERNAL_SHARED_SECRET ?? DEV_FALLBACK_SECRET` truc tiep trong injectAuthHeaders()
 * - neu quen thiet lap bien moi truong nay o production, Gateway VAN khoi dong binh thuong va
 * am tham ky MOI request bang chuoi 'dev-shared-secret-change-me' (da cong khai trong ma
 * nguon git) - fail OPEN thay vi fail CLOSED.
 *
 * Xu ly giong het packages/common-guard/src/guards/internal-auth.guard.ts (2 phia cua cung 1
 * bi mat chia se PHAI dong bo hanh vi): production (NODE_ENV=production) ma thieu bien moi
 * truong -> nem loi NGAY luc module nay duoc import (khi setupGateway() dang lap rap cac
 * proxy REST luc khoi dong - xem setup-gateway.ts), khien Gateway khong khoi dong duoc thay vi
 * am tham fail-open luc runtime. Ngoai production -> giu fallback dev-only nhung Logger.warn 1
 * lan (ham nay chi chay 1 lan luc module-load nen khong can co "hasWarned" nhu ban phia guard).
 */
function resolveInternalSharedSecret(): string {
  const envSecret = process.env.INTERNAL_SHARED_SECRET;
  if (envSecret) return envSecret;

  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'INTERNAL_SHARED_SECRET chua duoc thiet lap trong moi truong production - tu choi khoi ' +
        'dong Gateway de tranh fail-open vao gia tri fallback dev da cong khai trong ma nguon.',
    );
  }

  logger.warn(
    'INTERNAL_SHARED_SECRET chua duoc thiet lap - dang dung gia tri fallback CHI DANH CHO ' +
      'DEV (khong an toan, da cong khai trong ma nguon). Tuyet doi khong dung trong production.',
  );
  return DEV_FALLBACK_INTERNAL_SHARED_SECRET;
}

/** Duoc giai quyet 1 lan luc module nay duoc import (xem ly do o resolveInternalSharedSecret). */
const RESOLVED_INTERNAL_SHARED_SECRET = resolveInternalSharedSecret();

/**
 * 26/10/2026: header ma service phia sau TIN (InternalAuthGuard @app/common-guard, app/auth.py cua
 * ml-service) - CHI Gateway duoc dat. Gom dung danh sach INTERNAL_AUTH_HEADERS + bi mat noi bo, cong
 * them moi header cung tien to (x-internal-*, x-user-*, x-org-*, x-organization-*) de 1 header moi
 * them vao sau nay cung khong lot qua neu quen cap nhat danh sach.
 */
const TRUSTED_HEADER_NAMES = new Set<string>(
  [...Object.values(INTERNAL_AUTH_HEADERS), INTERNAL_SHARED_SECRET_HEADER].map((name) => name.toLowerCase()),
);
const TRUSTED_HEADER_PREFIXES = ['x-internal-', 'x-user-', 'x-org-', 'x-organization-'];

export function isTrustedHeader(name: string): boolean {
  const lower = name.toLowerCase();
  return TRUSTED_HEADER_NAMES.has(lower) || TRUSTED_HEADER_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

/** Xoa moi header tin cay do client gui kem (REST va WebSocket upgrade). */
export function stripTrustedHeaders(proxyReq: Pick<ClientRequest, 'getHeaderNames' | 'removeHeader'>): void {
  for (const name of proxyReq.getHeaderNames()) {
    if (isTrustedHeader(name)) proxyReq.removeHeader(name);
  }
}

/**
 * Hook onProxyReq cua http-proxy-middleware: khi req.user da duoc middleware xac thuc JWT
 * gan (xem jwt-auth.middleware.ts), ghi cac header noi bo ma InternalAuthGuard (@app/common-guard)
 * o cac service phia sau se doc - Technical_Spec.md muc 6.
 *
 * Header `x-internal-secret` duoc dinh kem tren MOI request duoc proxy (ke ca route cong khai),
 * de service phia sau co the phan biet request thuc su di qua Gateway voi request goi thang
 * (bo qua Gateway) tu mot client tu khai bao header context de gia mao danh tinh (bo sung 21/07/2026).
 */
export function injectAuthHeaders(proxyReq: ClientRequest, req: IncomingMessage): void {
  // 26/10/2026: fix lo hong gia mao header (phat hien qua kiem thu Danh sach nhan vien): http-proxy
  // CHEP NGUYEN header cua client sang request toi service, ma truoc day ham nay chi GHI DE header
  // noi bo nao no dat - nhanh khong dat (vd x-department-id khi JWT khong co phong ban) de lot header
  // client tu khai, nen Manager chua co phong ban gui "x-department-id: <phong khac>" la doc duoc danh
  // sach nhan vien/anh nhan dien cua phong khac. Xoa TOAN BO header tin cay tu client TRUOC, roi moi dat
  // lai tu JWT da xac minh - anh huong pham vi phong ban cua MOI service, khong chi tinh nang nay.
  stripTrustedHeaders(proxyReq);
  proxyReq.setHeader(INTERNAL_SHARED_SECRET_HEADER, RESOLVED_INTERNAL_SHARED_SECRET);

  // 22/08/2026: forward correlation ID (xem correlation-id.middleware.ts, chay truoc middleware
  // nay trong pipeline nen header CHAC CHAN da co gia tri luc toi day) - dong bo tren MOI request
  // duoc proxy, khong phu thuoc trang thai xac thuc, mirror x-internal-secret o tren.
  const correlationId = req.headers?.[CORRELATION_ID_HEADER];
  if (correlationId) {
    proxyReq.setHeader(CORRELATION_ID_HEADER, correlationId);
  }

  const user = (req as RequestWithUser).user;
  if (!user) return;

  proxyReq.setHeader(INTERNAL_AUTH_HEADERS.ORG_ID, user.organizationId);
  proxyReq.setHeader(INTERNAL_AUTH_HEADERS.USER_ID, user.sub);
  // 09/12/2026: email co the chua ky tu ngoai ASCII (IsEmail cho phep local-part UTF-8) -> Node nem
  // ERR_INVALID_CHAR khi setHeader; chi ma hoa phan ngoai ASCII, email thuong giu nguyen. Guard giai ma lai.
  // Ma hoa ca '%' (hop le trong local-part) de guard khong giai ma nham email ASCII co '%'.
  proxyReq.setHeader(INTERNAL_AUTH_HEADERS.EMAIL, (user.email ?? '').replace(/[^\x20-\x24\x26-\x7E]+/g, encodeURIComponent));
  // 08/12/2026: ten vai tro tu tao co dau (vd "Kế toán") khong hop le trong header HTTP (Node nem ERR_INVALID_CHAR,
  // lam sap Gateway) - ma hoa tung ten bang encodeURIComponent (ca dau phay trong ten), phia nhan giai ma lai.
  proxyReq.setHeader(INTERNAL_AUTH_HEADERS.ROLES, (user.roles ?? []).map(encodeURIComponent).join(','));
  proxyReq.setHeader(INTERNAL_AUTH_HEADERS.PERMISSIONS, (user.permissions ?? []).join(','));
  // 28/07/2026: forward departmentId (xem ghi chu tai AuthContext, @app/common-dto) - chi dat
  // header khi co gia tri (khac null/undefined), tranh gui header rong vo nghia cho nguoi dung
  // chua duoc gan phong ban.
  if (user.departmentId) {
    proxyReq.setHeader(INTERNAL_AUTH_HEADERS.DEPARTMENT_ID, user.departmentId);
  }
  // 08/12/2026: pham vi du lieu cua vai tro + cac phong ban trong pham vi (ca phong con) - service
  // phia sau doc lai qua InternalAuthGuard; token cu khong co dataScope thi khong dat (-> 'self').
  if (user.dataScope) {
    proxyReq.setHeader(INTERNAL_AUTH_HEADERS.DATA_SCOPE, user.dataScope);
  }
  if (user.departmentIds?.length) {
    proxyReq.setHeader(INTERNAL_AUTH_HEADERS.DEPARTMENT_IDS, user.departmentIds.join(','));
  }
  // 16/09/2026: "Super Admin" - forward co isSuperAdmin tu JWT (mac dinh false/undefined cho MOI
  // nguoi dung thuong, xem chu thich AuthContext.isSuperAdmin @app/common-dto) de InternalAuthGuard
  // phia sau doc lai dung gia tri.
  proxyReq.setHeader(INTERNAL_AUTH_HEADERS.IS_SUPER_ADMIN, String(user.isSuperAdmin ?? false));
}
