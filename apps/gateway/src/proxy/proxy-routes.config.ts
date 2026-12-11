/**
 * Bang dinh tuyen reverse proxy cua Gateway - Technical_Spec.md muc 6.
 * targetConfigKey la duong dan dot-path toi configuration.ts (vd 'services.iam').
 */
import type { OptionalModule } from '@app/common-dto';

export interface RestProxyRouteGroup {
  prefixes: string[];
  targetConfigKey: string;
  // 03/10/2026: tuy chon ghi de thoi gian cho proxy (ms) - mac dinh dung PROXY_TIMEOUT_MS chung
  // (30s, rest-proxy.factory.ts) neu khong dat. Phat hien qua rieng soat: 30s chung cho MOI route
  // la qua gat gao voi tai len/tai xuong file lon (document-service) va bao cao/suy luan ML nang
  // (analytics/ml-service) - 1 request CHAM nhung VAN khoe manh (khong hang that) se bi huy giua
  // chung, tra ve 502 oan uong cho nguoi dung dang cho ket qua binh thuong.
  timeoutMs?: number;
  // 11/12/2026: module tuy chon can BAT het thi nhom route nay moi duoc proxy; thieu 1 module -> 503
  // GATEWAY_MODULE_DISABLED (xem setup-gateway.ts, packages/common-dto/src/constants/modules.constant.ts).
  modules?: OptionalModule[];
}

/** Thoi gian cho rieng cho cac route co the hop ly mat >30s (tai file lon, bao cao/suy luan ML). */
const EXTENDED_PROXY_TIMEOUT_MS = 120_000;

export const REST_PROXY_ROUTES: RestProxyRouteGroup[] = [
  {
    // 16/09/2026: them '/api/v1/platform-admin' (tinh nang moi "Super Admin") - cung iam-service,
    // noi giu Organization/User (xem platform-admin module).
    prefixes: ['/api/v1/auth', '/api/v1/users', '/api/v1/departments', '/api/v1/roles', '/api/v1/platform-admin', '/api/v1/trash/iam'],
    targetConfigKey: 'services.iam',
  },
  {
    prefixes: ['/api/v1/projects', '/api/v1/tasks', '/api/v1/trash/projects'],
    targetConfigKey: 'services.projectTask',
  },
  {
    prefixes: ['/api/v1/folders', '/api/v1/files', '/api/v1/trash/documents'],
    targetConfigKey: 'services.document',
    timeoutMs: EXTENDED_PROXY_TIMEOUT_MS, // tai len/tai xuong file lon co the hop ly mat hon 30s
  },
  {
    // 28/07/2026: them '/api/v1/failed-events' (nang cap Dead Letter Queue) - endpoint quan tri
    // moi (chi Org Admin, PERMISSIONS.SYSTEM_MANAGE) xem danh sach event xu ly loi vinh vien,
    // dat trong Notification Service (noi da co MongoDB + la service "cac trang quan tri xem
    // thong tin he thong" - xem failed-events module).
    prefixes: ['/api/v1/notifications', '/api/v1/failed-events'],
    targetConfigKey: 'services.notification',
  },
  {
    // 24/10/2026: them '/api/v1/chatbot' (Chat bot noi bo, Technical_Spec.md muc 23) - module chatbot
    // nam trong analytics-service (dung chung client Gemini/Groq cua "Nhan xet AI", khong them
    // container moi). 1 cau hoi co the qua nhieu vong goi tool nen cung huong tran thoi gian mo rong.
    prefixes: ['/api/v1/analytics', '/api/v1/chatbot'],
    targetConfigKey: 'services.analytics',
    timeoutMs: EXTENDED_PROXY_TIMEOUT_MS, // "Nhan xet AI"/bao cao tong hop/chat bot co the mat hon 30s
  },
  {
    // 04/08/2026: CRM-lite Service (Technical_Spec.md muc 16).
    // 10/12/2026: them /pipelines - quy trinh ban hang tu cau hinh (crm-service).
    prefixes: ['/api/v1/customers', '/api/v1/deals', '/api/v1/pipelines', '/api/v1/trash/crm'],
    targetConfigKey: 'services.crm',
    modules: ['crm'],
  },
  {
    // 05/08/2026: HRM-lite Service (Technical_Spec.md muc 17).
    // 15/09/2026: them '/api/v1/calendar-events' (Lich cong ty, cung service hrm-service).
    // 22/09/2026: them '/api/v1/attendance-adjustments', '/api/v1/overtime-requests' (giai
    // trinh/duyet cham cong, dang ky/duyet tang ca) va '/api/v1/leave-policy' (chinh sach nghi
    // phep theo Luat LD VN) - ca 3 deu la endpoint MOI cung hrm-service, thieu prefix o day se
    // khien Gateway tra 404 "Cannot GET/POST ..." du service da co san route (phat hien qua smoke
    // test thu cong sau khi rebuild Docker - danh sach prefix nay PHAI duoc cap nhat THU CONG moi
    // khi hrm-service co prefix route moi, khong tu dong suy ra tu controller).
    // 04/11/2026: them '/api/v1/timesheets' (ky cong, ngoai le) va '/api/v1/work-calendar' (lich lam viec).
    // 10/12/2026: them '/api/v1/payroll', '/api/v1/contracts', '/api/v1/offboarding' (tinh luong, hop dong, nghi viec).
    // 11/12/2026: 3 prefix luong tach thanh nhom rieng ngay duoi (module payroll tat duoc doc lap voi hrm).
    prefixes: [
      '/api/v1/attendance',
      // 10/12/2026: thung rac cua hrm.
      '/api/v1/trash/hrm',
      '/api/v1/leave-requests',
      '/api/v1/calendar-events',
      '/api/v1/attendance-adjustments',
      '/api/v1/overtime-requests',
      '/api/v1/leave-policy',
      '/api/v1/timesheets',
      '/api/v1/work-calendar',
    ],
    targetConfigKey: 'services.hrm',
    modules: ['hrm'],
  },
  {
    // 11/12/2026: luong, hop dong, nghi viec - cung hrm-service nhung la module payroll rieng (chi an duoc).
    prefixes: ['/api/v1/payroll', '/api/v1/contracts', '/api/v1/offboarding'],
    targetConfigKey: 'services.hrm',
    modules: ['hrm', 'payroll'],
  },
  {
    // 24/09/2026: ML Service (Layer 3 Anomaly Detection, Technical_Spec.md muc 19) - service
    // Python/FastAPI dau tien cua du an, van la 1 muc trong bang dinh tuyen nay giong het cac
    // service Node khac (Gateway khong phan biet ngon ngu backend, chi proxy HTTP thuan).
    prefixes: ['/api/v1/ml'],
    targetConfigKey: 'services.ml',
    timeoutMs: EXTENDED_PROXY_TIMEOUT_MS, // IsolationForest tren toan to chuc co the mat hon 30s
  },
  {
    // 28/09/2026: Messaging Service (nhan tin noi bo 1:1 va nhom/kenh).
    prefixes: ['/api/v1/conversations'],
    targetConfigKey: 'services.messaging',
  },
  {
    // 15/10/2026: Inventory Service (Danh muc san pham + Kho, gan giao dich khach hang de phan
    // tich xu huong thi truong - Technical_Spec.md muc 22).
    prefixes: ['/api/v1/product-categories', '/api/v1/products', '/api/v1/warehouses', '/api/v1/stock', '/api/v1/stock-movements', '/api/v1/trash/inventory'],
    targetConfigKey: 'services.inventory',
    modules: ['inventory'],
  },
  {
    // 11/12/2026: giao dich theo khach hang gan san pham Kho voi khach hang CRM - can ca 2 module.
    prefixes: ['/api/v1/customer-purchases'],
    targetConfigKey: 'services.inventory',
    modules: ['inventory', 'crm'],
  },
  {
    // 10/12/2026: Accounting Service (ke toan - Technical_Spec.md muc 35). Bao cao tong hop co the cham hon 30s.
    prefixes: ['/api/v1/accounting', '/api/v1/trash/accounting'],
    targetConfigKey: 'services.accounting',
    modules: ['accounting'],
    timeoutMs: EXTENDED_PROXY_TIMEOUT_MS,
  },
];

export interface WsProxyRoute {
  prefix: string;
  targetConfigKey: string;
  pathRewrite: Record<string, string>;
}

export const WS_PROXY_ROUTES: WsProxyRoute[] = [
  {
    prefix: '/ws/notifications',
    targetConfigKey: 'services.notification',
    pathRewrite: { '^/ws/notifications': '/socket.io' },
  },
  {
    prefix: '/ws/analytics',
    targetConfigKey: 'services.analytics',
    pathRewrite: { '^/ws/analytics': '/socket.io' },
  },
  {
    // 28/09/2026: Messaging Service - mirror y het '/ws/notifications' o tren.
    prefix: '/ws/messaging',
    targetConfigKey: 'services.messaging',
    pathRewrite: { '^/ws/messaging': '/socket.io' },
  },
];
