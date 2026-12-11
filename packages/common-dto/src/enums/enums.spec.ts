import { TaskStatus, ProjectStatus, TASK_STATUS_TRANSITIONS } from './task-status.enum';
import { DealStage, DEAL_STAGE_TRANSITIONS } from './deal-stage.enum';
import { LeaveRequestStatus } from './leave-request-status.enum';
import { CalendarEventType } from './calendar-event-type.enum';
import { LEAVE_TYPE_RULES, LeaveType } from './leave-type.enum';
import { TIMESHEET_SYMBOL_VALUE, TimesheetSymbol } from './timesheet-symbol.enum';
import { DefaultRoleName, PERMISSIONS, DEFAULT_ROLE_PERMISSIONS } from './permission.enum';

/**
 * 16/09/2026: bo sung - toan bo enum/hang so trong thu muc nay (dung chung boi 6 service backend +
 * frontend) truoc day KHONG co test nao, khien coverageThreshold "functions" (30%) cua goi
 * common-dto tut xuong 28.57% sau 1 lan chay lai toan bo gate (phat hien qua merge nhanh frontend
 * cua Tien). Cac enum nay la HOP DONG du lieu quan trong (gia tri chuoi duoc luu thang vao DB/so
 * sanh xuyen nhieu service) - 1 lan doi ten/xoa nham 1 gia tri se gay loi ngam rat kho phat hien
 * (vd DB da co san hang nghin dong voi gia tri cu). Test nay khong chi lap day nguong coverage ma
 * con la 1 luoi an toan that su chong doi ten/xoa nham.
 */
describe('TaskStatus / ProjectStatus', () => {
  it('giu dung 3 gia tri TaskStatus (khop schema DB hien co)', () => {
    expect(Object.values(TaskStatus)).toEqual(['TODO', 'DOING', 'DONE']);
  });

  it('giu dung 3 gia tri ProjectStatus', () => {
    expect(Object.values(ProjectStatus)).toEqual(['ACTIVE', 'COMPLETED', 'ARCHIVED']);
  });

  it('TASK_STATUS_TRANSITIONS co du 3 khoa, khong co chuyen tiep nao tro ve chinh no', () => {
    for (const status of Object.values(TaskStatus)) {
      expect(TASK_STATUS_TRANSITIONS[status]).toBeDefined();
      expect(TASK_STATUS_TRANSITIONS[status]).not.toContain(status);
    }
  });
});

describe('DealStage', () => {
  it('giu dung 6 gia tri (khop pipeline ban hang CRM-lite)', () => {
    expect(Object.values(DealStage)).toEqual(['NEW', 'CONTACTED', 'PROPOSAL', 'NEGOTIATION', 'WON', 'LOST']);
  });

  it('WON/LOST la trang thai CUOI - khong con chuyen tiep nao', () => {
    expect(DEAL_STAGE_TRANSITIONS[DealStage.WON]).toEqual([]);
    expect(DEAL_STAGE_TRANSITIONS[DealStage.LOST]).toEqual([]);
  });

  it('4 giai doan dang hoat dong deu chuyen tiep duoc toi WON va LOST', () => {
    const activeStages = [DealStage.NEW, DealStage.CONTACTED, DealStage.PROPOSAL, DealStage.NEGOTIATION];
    for (const stage of activeStages) {
      expect(DEAL_STAGE_TRANSITIONS[stage]).toContain(DealStage.WON);
      expect(DEAL_STAGE_TRANSITIONS[stage]).toContain(DealStage.LOST);
      expect(DEAL_STAGE_TRANSITIONS[stage]).not.toContain(stage);
    }
  });
});

describe('LeaveRequestStatus / CalendarEventType', () => {
  it('giu dung 3 gia tri LeaveRequestStatus', () => {
    expect(Object.values(LeaveRequestStatus)).toEqual(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']);
  });

  // 04/11/2026: them MAKEUP_WORKDAY (ngay lam bu).
  it('giu dung 3 gia tri CalendarEventType', () => {
    expect(Object.values(CalendarEventType)).toEqual(['HOLIDAY', 'EVENT', 'MAKEUP_WORKDAY']);
  });
});

// 04/11/2026: gia tri nay duoc luu vao DB va quyet dinh tru phep, tra luong, so cong.
describe('LeaveType / LEAVE_TYPE_RULES', () => {
  it('giu dung 3 loai nghi', () => {
    expect(Object.values(LeaveType)).toEqual(['ANNUAL', 'SICK', 'UNPAID']);
  });

  it('chi phep nam tru so du; nghi om van tra luong; nghi khong luong khong tra luong', () => {
    expect(LEAVE_TYPE_RULES).toEqual({
      ANNUAL: { paid: true, deductsBalance: true },
      SICK: { paid: true, deductsBalance: false },
      UNPAID: { paid: false, deductsBalance: false },
    });
  });
});

describe('TimesheetSymbol / TIMESHEET_SYMBOL_VALUE', () => {
  it('giu dung 8 ky hieu va moi ky hieu deu co so cong', () => {
    expect(Object.values(TimesheetSymbol)).toEqual(['X', 'Q', 'LN', 'P', 'OM', 'KL', 'L', 'V']);
    expect(TIMESHEET_SYMBOL_VALUE).toEqual({ X: 1, Q: 1, LN: 0, P: 1, OM: 1, KL: 0, L: 1, V: 0 });
  });
});

describe('DefaultRoleName / PERMISSIONS / DEFAULT_ROLE_PERMISSIONS', () => {
  // 08/12/2026: them Giam doc (Director) - 4 vai tro mac dinh.
  it('giu dung 4 vai tro mac dinh (khop RolesService.seedDefaultRoles())', () => {
    expect(Object.values(DefaultRoleName)).toEqual(['Org Admin', 'Director', 'Manager', 'Employee']);
  });

  it('Org Admin luon ke thua TOAN BO permission he thong (khong sot key moi them ve sau)', () => {
    expect(DEFAULT_ROLE_PERMISSIONS[DefaultRoleName.ORG_ADMIN]).toEqual(Object.values(PERMISSIONS));
  });

  it('Manager/Employee chi la tap con cua toan bo permission (khong co key la)', () => {
    const allPermissions = new Set(Object.values(PERMISSIONS));
    for (const perm of DEFAULT_ROLE_PERMISSIONS[DefaultRoleName.MANAGER]) {
      expect(allPermissions.has(perm)).toBe(true);
    }
    for (const perm of DEFAULT_ROLE_PERMISSIONS[DefaultRoleName.EMPLOYEE]) {
      expect(allPermissions.has(perm)).toBe(true);
    }
  });

  // 03/10/2026 (thay the test 16/09/2026): Lich cong ty mo rong quyen - CALENDAR_MANAGE gio la "co
  // quan ly lich nang cao", Org Admin VA Manager deu co, rieng Employee thi khong (xem chu thich
  // permission.enum.ts va CalendarEventsService).
  it('CALENDAR_MANAGE thuoc ve Org Admin va Manager, khong o Employee', () => {
    expect(DEFAULT_ROLE_PERMISSIONS[DefaultRoleName.MANAGER]).toContain(PERMISSIONS.CALENDAR_MANAGE);
    expect(DEFAULT_ROLE_PERMISSIONS[DefaultRoleName.EMPLOYEE]).not.toContain(PERMISSIONS.CALENDAR_MANAGE);
  });

  // 15/10/2026: Inventory Service (Danh muc san pham + Kho) - mirror cau truc test CUSTOMER_VIEW/
  // DEAL_CREATE o CRM-lite: Manager quan ly toan bo (PRODUCT_MANAGE/WAREHOUSE_MANAGE), Employee chi
  // xem + tu ghi nhan giao dich cua khach hang minh phu trach (khong co CUSTOMER_PURCHASE_DELETE).
  it('PRODUCT_MANAGE/WAREHOUSE_MANAGE thuoc ve Org Admin va Manager, khong o Employee', () => {
    expect(DEFAULT_ROLE_PERMISSIONS[DefaultRoleName.MANAGER]).toContain(PERMISSIONS.PRODUCT_MANAGE);
    expect(DEFAULT_ROLE_PERMISSIONS[DefaultRoleName.MANAGER]).toContain(PERMISSIONS.WAREHOUSE_MANAGE);
    expect(DEFAULT_ROLE_PERMISSIONS[DefaultRoleName.EMPLOYEE]).not.toContain(PERMISSIONS.PRODUCT_MANAGE);
    expect(DEFAULT_ROLE_PERMISSIONS[DefaultRoleName.EMPLOYEE]).not.toContain(PERMISSIONS.WAREHOUSE_MANAGE);
  });

  it('Employee co CUSTOMER_PURCHASE_CREATE/UPDATE/VIEW nhung khong co DELETE', () => {
    const employeePerms = DEFAULT_ROLE_PERMISSIONS[DefaultRoleName.EMPLOYEE];
    expect(employeePerms).toContain(PERMISSIONS.CUSTOMER_PURCHASE_CREATE);
    expect(employeePerms).toContain(PERMISSIONS.CUSTOMER_PURCHASE_UPDATE);
    expect(employeePerms).toContain(PERMISSIONS.CUSTOMER_PURCHASE_VIEW);
    expect(employeePerms).not.toContain(PERMISSIONS.CUSTOMER_PURCHASE_DELETE);
  });

  // 24/10/2026: Chat bot noi bo - tien ich ngang hang, ca 3 vai tro mac dinh deu duoc dung.
  it('CHATBOT_USE thuoc ve ca 3 vai tro mac dinh', () => {
    expect(PERMISSIONS.CHATBOT_USE).toBe('chatbot:use');
    for (const role of Object.values(DefaultRoleName)) {
      expect(DEFAULT_ROLE_PERMISSIONS[role]).toContain(PERMISSIONS.CHATBOT_USE);
    }
  });
});
