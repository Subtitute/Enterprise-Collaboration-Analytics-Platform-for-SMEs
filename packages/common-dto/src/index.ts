export * from './events/event-types';
export * from './events/event-envelope';
// 28/07/2026: export schema DLQ dung chung (xem events/dead-letter-envelope.ts)
export * from './events/dead-letter-envelope';
export * from './dto/pagination.dto';
export * from './dto/error-response.dto';
export * from './enums/task-status.enum';
export * from './enums/permission.enum';
// 04/08/2026: CRM-lite - xem enums/deal-stage.enum.ts.
export * from './enums/deal-stage.enum';
// 05/08/2026: HRM-lite - xem enums/leave-request-status.enum.ts.
export * from './enums/leave-request-status.enum';
// 15/09/2026: Lich cong ty (HRM-lite mo rong) - xem enums/calendar-event-type.enum.ts.
export * from './enums/calendar-event-type.enum';
// 04/11/2026: loai nghi phep va ky hieu bang cong - xem enums/leave-type.enum.ts, enums/timesheet-symbol.enum.ts.
export * from './enums/leave-type.enum';
export * from './enums/timesheet-symbol.enum';
// 15/10/2026: Inventory Service (Danh muc san pham + Kho) - xem enums/stock-movement-type.enum.ts.
export * from './enums/stock-movement-type.enum';
export * from './interfaces/auth-context.interface';
export * from './constants/public-routes';
// 22/07/2026: export hang so bi mat noi bo dung chung (xem constants/internal-shared-secret.constant.ts)
export * from './constants/internal-shared-secret.constant';
// 20/08/2026: danh muc ma loi may doc duoc, dung cho rollout i18n (xem constants/error-codes.constant.ts)
export * from './constants/error-codes.constant';
// 22/08/2026: ten header correlation ID dung chung Gateway <-> cac service (xem constants/correlation-id.constant.ts)
export * from './constants/correlation-id.constant';
// 26/10/2026: pham vi du lieu 3 cap Org Admin/Manager/Employee dung chung (xem constants/data-scope.ts)
export * from './constants/data-scope';
// 11/12/2026: module tuy chon bat/tat qua ECAP_MODULES (xem constants/modules.constant.ts)
export * from './constants/modules.constant';
