import { BadRequestException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PERMISSIONS } from '@app/common-dto';
import { AnalyticsService } from './analytics.service';
import { CacheService } from '../cache/cache.service';

/**
 * Unit test cho AnalyticsService - tap trung vao diem review 21/07/2026: `range` (7d/30d/quarter)
 * phai duoc truyen xuyen suot xuong truy van SQL cho ca 3 endpoint truoc day KHONG nhan `range`
 * (summary, task-status-breakdown, project-progress), dung lai `resolveTaskTrendConfig()` giong
 * `getTaskTrend()` da lam (Technical_Spec.md muc 3.6, Wireframe.md muc 3/muc 7).
 *
 * Mock `DataSource.query` de kiem tra CHINH XAC interval SQL ('7 days'/'30 days'/'3 months')
 * duoc truyen vao tham so, khong can TimescaleDB that.
 *
 * (Bo sung 21/07/2026 - Technical_Spec.md muc 10, "unit test... tinh toan KPI cua Analytics"):
 * cac describe block "... - tinh toan/edge case" ben duoi bo sung phan con thieu la CHINH cong
 * thuc tinh toan KPI (ty le hoan thanh, guard chia cho 0, gop nhom trang thai, anh xa hang DB ->
 * DTO) - phan test o tren chi xac minh `range` duoc truyen dung xuong SQL, chua kiem tra ket qua
 * tinh toan/hinh dang response tra ve cho frontend.
 */
describe('AnalyticsService', () => {
  let service: AnalyticsService;
  let queryMock: jest.Mock;
  let dataSourceMock: Pick<DataSource, 'query'>;
  let cacheServiceMock: { getJson: jest.Mock; setJson: jest.Mock };

  beforeEach(() => {
    queryMock = jest.fn().mockResolvedValue([]);
    dataSourceMock = { query: queryMock };
    cacheServiceMock = {
      getJson: jest.fn().mockResolvedValue(null),
      setJson: jest.fn().mockResolvedValue(undefined),
    };

    service = new AnalyticsService(
      dataSourceMock as DataSource,
      cacheServiceMock as unknown as CacheService,
    );
  });

  // 25/08/2026: unit test moi cho departmentExists() (fix ra soat bao mat - xem
  // apps/analytics-service/src/ai-insights/ai-insights.service.ts giai thich day du ly do).
  describe('departmentExists', () => {
    it('tra ve true khi dim_user co it nhat 1 user cua DUNG to chuc thuoc phong ban do', async () => {
      queryMock.mockResolvedValueOnce([{ exists: true }]);

      await expect(service.departmentExists('org-1', 'dept-1')).resolves.toBe(true);
      expect(queryMock).toHaveBeenCalledWith(expect.stringContaining('dim_user'), ['org-1', 'dept-1']);
    });

    it('tra ve false khi khong co user nao cua to chuc do thuoc phong ban nay (vd UUID bia dat)', async () => {
      queryMock.mockResolvedValueOnce([{ exists: false }]);

      await expect(service.departmentExists('org-1', 'dept-gia-mao')).resolves.toBe(false);
    });
  });

  // 22/09/2026: unit test moi cho listActiveDepartmentIds() - dung boi AiInsightsService de quet
  // KPI nhieu phong ban cung luc (xem ai-insights.service.ts).
  describe('listActiveDepartmentIds', () => {
    it('tra ve danh sach departmentId tu dim_user, loc dung theo organizationId', async () => {
      queryMock.mockResolvedValueOnce([{ department_id: 'dept-1' }, { department_id: 'dept-2' }]);

      const result = await service.listActiveDepartmentIds('org-1');

      expect(result).toEqual(['dept-1', 'dept-2']);
      expect(queryMock).toHaveBeenCalledWith(expect.stringContaining('dim_user'), ['org-1']);
    });

    it('tra ve mang rong khi to chuc chua co phong ban nao', async () => {
      queryMock.mockResolvedValueOnce([]);

      await expect(service.listActiveDepartmentIds('org-1')).resolves.toEqual([]);
    });
  });

  // 23/09/2026: unit test moi cho listDepartmentIdsManagedBy() - dung boi getRecentActivity() de
  // xac dinh pham vi hien thi cua 1 Manager (xem describe('getRecentActivity...') ben duoi).
  describe('listDepartmentIdsManagedBy', () => {
    it('tra ve danh sach departmentId tu dim_department_manager, loc dung theo organizationId + managerId', async () => {
      queryMock.mockResolvedValueOnce([{ department_id: 'dept-1' }, { department_id: 'dept-2' }]);

      const result = await service.listDepartmentIdsManagedBy('org-1', 'mgr-1');

      expect(result).toEqual(['dept-1', 'dept-2']);
      expect(queryMock).toHaveBeenCalledWith(expect.stringContaining('dim_department_manager'), ['org-1', 'mgr-1']);
    });

    it('tra ve mang rong khi khong phu trach phong ban nao', async () => {
      queryMock.mockResolvedValueOnce([]);

      await expect(service.listDepartmentIdsManagedBy('org-1', 'mgr-1')).resolves.toEqual([]);
    });
  });

  describe('getSummary / computeSummary', () => {
    it('mac dinh range="7d" khi khong truyen gi (giong default cua getTaskTrend)', async () => {
      queryMock.mockResolvedValueOnce([{ total_tasks_created: '2', total_tasks_completed: '1' }]);
      queryMock.mockResolvedValueOnce([{ new_documents: '0' }]);
      queryMock.mockResolvedValueOnce([{ active_users: '0' }]);

      await service.getSummary('org-1', '7d');

      for (const call of queryMock.mock.calls) {
        expect(call[1]).toEqual(['org-1', '7 days']);
      }
    });

    it('truyen interval "30 days" xuong ca 3 truy van con khi range=30d', async () => {
      queryMock.mockResolvedValue([{}]);

      await service.getSummary('org-1', '30d');

      expect(queryMock).toHaveBeenCalledTimes(3);
      for (const call of queryMock.mock.calls) {
        expect(call[1]).toEqual(['org-1', '30 days']);
      }
    });

    it('truyen interval "3 months" khi range=quarter', async () => {
      queryMock.mockResolvedValue([{}]);

      await service.getSummary('org-1', 'quarter');

      for (const call of queryMock.mock.calls) {
        expect(call[1]).toEqual(['org-1', '3 months']);
      }
    });

    it('nem BadRequestException voi range khong hop le, khong goi DataSource.query', async () => {
      await expect(service.getSummary('org-1', 'invalid')).rejects.toThrow(BadRequestException);
      expect(queryMock).not.toHaveBeenCalled();
    });

    it('cache Redis theo key rieng cho tung range (tranh tra nham KPI cua range khac)', async () => {
      queryMock.mockResolvedValue([{}]);

      await service.getSummary('org-1', '7d');
      await service.getSummary('org-1', '30d');

      expect(cacheServiceMock.getJson).toHaveBeenNthCalledWith(1, 'analytics:summary:org-1:7d');
      expect(cacheServiceMock.getJson).toHaveBeenNthCalledWith(2, 'analytics:summary:org-1:30d');
    });
  });

  describe('getSummary / computeSummary - tinh toan ty le hoan thanh (KPI) va edge case', () => {
    /** Gan tung lan goi query() theo dung thu tu ma computeSummary() thuc su goi: task -> doc -> active users. */
    function mockThreeQueries(taskRow: Record<string, unknown>, docRow: Record<string, unknown>, activeRow: Record<string, unknown>) {
      queryMock
        .mockResolvedValueOnce([taskRow])
        .mockResolvedValueOnce([docRow])
        .mockResolvedValueOnce([activeRow]);
    }

    it('tra ve thang cache Redis ngay neu co, KHONG goi DataSource.query', async () => {
      const cached = {
        totalTasksCreated: 99,
        totalTasksCompleted: 50,
        completionRate: 51,
        newDocumentsThisWeek: 1,
        activeUsersLast7Days: 2,
      };
      cacheServiceMock.getJson.mockResolvedValueOnce(cached);

      const result = await service.getSummary('org-1', '7d');

      expect(result).toEqual(cached);
      expect(queryMock).not.toHaveBeenCalled();
      expect(cacheServiceMock.setJson).not.toHaveBeenCalled();
    });

    it('tinh dung completionRate = round(completed/created*100) va ghi lai cache voi TTL 8 giay', async () => {
      mockThreeQueries(
        { total_tasks_created: '10', total_tasks_completed: '4' },
        { new_documents: '3' },
        { active_users: '5' },
      );

      const result = await service.getSummary('org-1', '7d');

      expect(result).toEqual({
        totalTasksCreated: 10,
        totalTasksCompleted: 4,
        completionRate: 40,
        newDocumentsThisWeek: 3,
        activeUsersLast7Days: 5,
      });
      expect(cacheServiceMock.setJson).toHaveBeenCalledWith('analytics:summary:org-1:7d', result, 8);
    });

    it('guard chia cho 0: completionRate = 0 khi khong co task nao', async () => {
      mockThreeQueries(
        { total_tasks_created: '0', total_tasks_completed: '0' },
        { new_documents: '0' },
        { active_users: '0' },
      );

      const result = await service.getSummary('org-empty', '7d');

      expect(result.totalTasksCreated).toBe(0);
      expect(result.completionRate).toBe(0);
    });

    it('completionRate = 100 khi tat ca task da tao deu DONE', async () => {
      mockThreeQueries(
        { total_tasks_created: '7', total_tasks_completed: '7' },
        { new_documents: '0' },
        { active_users: '1' },
      );

      const result = await service.getSummary('org-done', '30d');

      expect(result.completionRate).toBe(100);
    });

    it('lam tron completionRate ve so nguyen gan nhat (1/3 -> 33%, khong phai 33.33)', async () => {
      mockThreeQueries(
        { total_tasks_created: '3', total_tasks_completed: '1' },
        { new_documents: '0' },
        { active_users: '0' },
      );

      const result = await service.getSummary('org-round', '7d');

      expect(result.completionRate).toBe(33);
    });

    it('toNumber guard: cac truong thieu/undefined tu DB tra ve 0 thay vi NaN', async () => {
      mockThreeQueries({}, {}, {});

      const result = await service.getSummary('org-missing-fields', '7d');

      expect(result).toEqual({
        totalTasksCreated: 0,
        totalTasksCompleted: 0,
        completionRate: 0,
        newDocumentsThisWeek: 0,
        activeUsersLast7Days: 0,
      });
    });

    it('cau truy van dem task loai tru task_id co event task.deleted (NOT EXISTS) - Fix 1 22/07/2026', async () => {
      mockThreeQueries(
        { total_tasks_created: '1', total_tasks_completed: '0' },
        { new_documents: '0' },
        { active_users: '0' },
      );

      await service.getSummary('org-1', '7d');

      const [taskSql] = queryMock.mock.calls[0];
      expect(taskSql).toContain("d.event_type = 'task.deleted'");
      expect(taskSql).toContain("pd.event_type = 'project.deleted'");
    });

    // 28/07/2026: KPI theo phong ban - filter chi duoc them vao truy van dem task (taskRow, call
    // dau tien) khi departmentId duoc truyen, va PHAI vang mat khi khong truyen (mac dinh).
    it('them filter dim_user.department_id vao truy van dem task khi departmentId duoc truyen', async () => {
      mockThreeQueries(
        { total_tasks_created: '1', total_tasks_completed: '0' },
        { new_documents: '0' },
        { active_users: '0' },
      );

      await service.getSummary('org-1', '7d', 'dept-1');

      const [taskSql, taskParams] = queryMock.mock.calls[0];
      expect(taskSql).toContain("fte.event_type = 'task.assigned'");
      expect(taskSql).toContain('JOIN dim_user du ON du.user_id = fte.assignee_id');
      expect(taskSql).toContain('du.department_id = $3');
      expect(taskParams).toEqual(['org-1', '7 days', 'dept-1']);

      // 26/10/2026: doi chu dich - khi loc phong ban, 2 truy van con lai (document/active-users)
      // cung chi dem nguoi thuc hien thuoc phong ban (truoc day luon la so toan to chuc).
      const [docSql, docParams] = queryMock.mock.calls[1];
      const [activeSql, activeParams] = queryMock.mock.calls[2];
      expect(docSql).toContain('actor_id IN (SELECT user_id FROM dim_user WHERE department_id = $3)');
      expect(activeSql).toContain('actor_id IN (SELECT user_id FROM dim_user WHERE department_id = $3)');
      expect(docParams).toEqual(['org-1', '7 days', 'dept-1']);
      expect(activeParams).toEqual(['org-1', '7 days', 'dept-1']);
    });

    it('KHONG co filter dim_user khi khong truyen departmentId', async () => {
      mockThreeQueries(
        { total_tasks_created: '1', total_tasks_completed: '0' },
        { new_documents: '0' },
        { active_users: '0' },
      );

      await service.getSummary('org-1', '7d');

      const [taskSql, taskParams] = queryMock.mock.calls[0];
      expect(taskSql).not.toContain('dim_user');
      expect(taskParams).toEqual(['org-1', '7 days']);
    });

    // 28/07/2026: cacheKey Redis phai phan biet theo departmentId de tranh tra nham KPI cua 1
    // phong ban khac (hoac cua truy van khong loc) tu cache.
    it('cacheKey Redis rieng cho tung departmentId, khong trung voi cacheKey khong loc phong ban', async () => {
      queryMock.mockResolvedValue([{}]);

      await service.getSummary('org-1', '7d', 'dept-1');
      await service.getSummary('org-1', '7d', 'dept-2');
      await service.getSummary('org-1', '7d');

      expect(cacheServiceMock.getJson).toHaveBeenNthCalledWith(1, 'analytics:summary:org-1:7d:dept:dept-1');
      expect(cacheServiceMock.getJson).toHaveBeenNthCalledWith(2, 'analytics:summary:org-1:7d:dept:dept-2');
      expect(cacheServiceMock.getJson).toHaveBeenNthCalledWith(3, 'analytics:summary:org-1:7d');
    });

    // 25/07/2026 (Fix 1 - Major, audit): cau truy van dem task PHAI dung 1 cohort DUY NHAT
    // (created_tasks JOIN latest_status), giong HET pattern cua getTaskStatusBreakdown()/
    // getProjectProgress() o duoi trong file nay - thay vi 2 count(...) FILTER doc lap tren
    // 2 event_type khac nhau cua CUNG 1 tap hang loc theo `time`. Harness hien tai chi mock
    // ket qua DataSource.query() (khong co Postgres/TimescaleDB that de chay SQL that), nen
    // khong the "chay" cohort join va tu no kiem chung ket qua - test ben duoi kiem tra
    // HINH DANG SQL (cau truc CTE/JOIN) de dam bao khong quay lai kieu 2-FILTER-doc-lap cu, va
    // 1 test rieng kiem tra bat bien completionRate <= 100% tren gia tri hang tra ve dung hinh
    // dang cohort (total_tasks_completed la tap con cua total_tasks_created). KHONG chay duoc
    // integration test that voi Postgres/Timescale that trong moi truong nay (khong co ket noi
    // DB dev dang chay san cho task nay) - can luu y truoc khi coi day la kiem chung day du.
    it('dung cohort created_tasks JOIN latest_status (giong getTaskStatusBreakdown/getProjectProgress) thay vi 2 FILTER doc lap - Fix 1 (Major) 25/07/2026', async () => {
      mockThreeQueries(
        { total_tasks_created: '5', total_tasks_completed: '5' },
        { new_documents: '0' },
        { active_users: '0' },
      );

      await service.getSummary('org-1', '7d');

      const [taskSql] = queryMock.mock.calls[0];
      expect(taskSql).toContain('WITH created_tasks AS');
      expect(taskSql).toContain("t.event_type = 'task.created'");
      expect(taskSql).toContain('latest_status AS');
      expect(taskSql).toContain("event_type = 'task.status_changed'");
      expect(taskSql).toContain('LEFT JOIN latest_status ls ON ls.task_id = ct.task_id');
      // total_tasks_completed phai duoc tinh BANG FILTER tren KET QUA JOIN cua chinh cohort
      // created_tasks (bien ct/ls), khong phai FILTER doc lap tren fact_task_events tho nhu SQL cu.
      expect(taskSql).toContain("FILTER (WHERE COALESCE(ls.to_status, 'TODO') = 'DONE')");
      expect(taskSql).not.toMatch(/count\(DISTINCT task_id\) FILTER \(WHERE event_type = 'task\.created'\)/);
    });

    it('task duoc TAO TRUOC khoang thoi gian roi mo lai/hoan thanh lai BEN TRONG khoang khong duoc dem (khong thuoc cohort) - completionRate khong the vuot 100% - Fix 1 (Major) 25/07/2026', async () => {
      // Mo phong ket qua truy van cohort: to chuc co 2 task duoc TAO trong khoang (cohort size=2),
      // ca 2 hien dang DONE -> total_tasks_completed toi da BANG total_tasks_created (2), khong
      // the vuot qua du co bao nhieu task CU (tao truoc khoang) duoc "mo lai roi hoan thanh lai"
      // NGAY TRONG khoang di nua - vi cac task CU do khong nam trong created_tasks (dieu kien
      // t.time >= now() - interval AND event_type = 'task.created' khong khop) nen KHONG duoc
      // JOIN vao ket qua, dung nhu thiet ke cohort.
      mockThreeQueries(
        { total_tasks_created: '2', total_tasks_completed: '2' },
        { new_documents: '0' },
        { active_users: '0' },
      );

      const result = await service.getSummary('org-1', '7d');

      expect(result.totalTasksCompleted).toBeLessThanOrEqual(result.totalTasksCreated);
      expect(result.completionRate).toBeLessThanOrEqual(100);
      expect(result.completionRate).toBe(100);
    });
  });

  // 22/07/2026: bo sung - Fix 4 (cache Redis khong duoc phep la 1 dependency cung bat buoc).
  describe('getSummary - Redis loi khong lam sap request (Fix 4)', () => {
    function mockThreeQueriesRaw() {
      queryMock
        .mockResolvedValueOnce([{ total_tasks_created: '2', total_tasks_completed: '1' }])
        .mockResolvedValueOnce([{ new_documents: '0' }])
        .mockResolvedValueOnce([{ active_users: '0' }]);
    }

    it('doc cache Redis loi (vd mat ket noi) -> coi nhu cache miss, van tra ve KPI tinh tu TimescaleDB', async () => {
      cacheServiceMock.getJson.mockRejectedValueOnce(new Error('Redis connection timeout'));
      mockThreeQueriesRaw();

      const result = await service.getSummary('org-1', '7d');

      expect(result.totalTasksCreated).toBe(2);
      expect(queryMock).toHaveBeenCalledTimes(3);
    });

    it('ghi cache Redis loi -> khong throw, van tra ve ket qua da tinh cho request nay', async () => {
      mockThreeQueriesRaw();
      cacheServiceMock.setJson.mockRejectedValueOnce(new Error('Redis connection timeout'));

      const result = await service.getSummary('org-1', '7d');

      expect(result.totalTasksCreated).toBe(2);
    });
  });

  describe('getTaskStatusBreakdown', () => {
    it('truyen sinceInterval cua range lam tham so $2 va giu projectId la tham so cuoi khi co loc du an', async () => {
      queryMock.mockResolvedValue([]);

      await service.getTaskStatusBreakdown('org-1', '30d', 'project-1');

      const [, params] = queryMock.mock.calls[0];
      expect(params).toEqual(['org-1', '30 days', 'project-1']);
    });

    it('khong co tham so projectId khi khong loc theo du an', async () => {
      queryMock.mockResolvedValue([]);

      await service.getTaskStatusBreakdown('org-1', '7d');

      const [, params] = queryMock.mock.calls[0];
      expect(params).toEqual(['org-1', '7 days']);
    });

    it('nem BadRequestException voi range khong hop le', async () => {
      await expect(service.getTaskStatusBreakdown('org-1', '1y')).rejects.toThrow(BadRequestException);
    });

    // 28/07/2026: KPI theo phong ban - departmentId la tham so THU 4 (sau projectId), phai la
    // tham so SQL cuoi cung ke ca khi ca projectId lan departmentId cung duoc truyen.
    it('them filter dim_user.department_id lam tham so SQL cuoi khi departmentId duoc truyen (ca khi co ca projectId)', async () => {
      queryMock.mockResolvedValue([]);

      await service.getTaskStatusBreakdown('org-1', '30d', 'project-1', 'dept-1');

      const [sql, params] = queryMock.mock.calls[0];
      expect(sql).toContain("fte.event_type = 'task.assigned'");
      expect(sql).toContain('JOIN dim_user du ON du.user_id = fte.assignee_id');
      expect(sql).toContain('du.department_id = $4');
      expect(params).toEqual(['org-1', '30 days', 'project-1', 'dept-1']);
    });

    it('them filter dim_user.department_id lam tham so $3 khi CHI truyen departmentId (khong co projectId)', async () => {
      queryMock.mockResolvedValue([]);

      await service.getTaskStatusBreakdown('org-1', '7d', undefined, 'dept-1');

      const [sql, params] = queryMock.mock.calls[0];
      expect(sql).toContain('du.department_id = $3');
      expect(params).toEqual(['org-1', '7 days', 'dept-1']);
    });

    it('KHONG co filter dim_user khi khong truyen departmentId', async () => {
      queryMock.mockResolvedValue([]);

      await service.getTaskStatusBreakdown('org-1', '7d');

      const [sql] = queryMock.mock.calls[0];
      expect(sql).not.toContain('dim_user');
    });
  });

  describe('getTaskStatusBreakdown - gop nhom trang thai HIEN TAI va edge case', () => {
    it('gop dung so luong task theo tung trang thai tra ve tu DB, giu TODO=0 neu DB khong tra hang TODO', async () => {
      queryMock.mockResolvedValue([
        { status: 'DOING', count: 3 },
        { status: 'DONE', count: 2 },
      ]);

      const result = await service.getTaskStatusBreakdown('org-1', '7d');

      expect(result).toEqual({ TODO: 0, DOING: 3, DONE: 2 });
    });

    it('tra ve toan bo 0 khi du an/to chuc chua co task nao trong khoang range (khong co du lieu)', async () => {
      queryMock.mockResolvedValue([]);

      const result = await service.getTaskStatusBreakdown('org-empty', '7d');

      expect(result).toEqual({ TODO: 0, DOING: 0, DONE: 0 });
    });

    it('bo qua (khong cong don) cac gia tri status nam ngoai TODO/DOING/DONE', async () => {
      queryMock.mockResolvedValue([{ status: 'UNKNOWN_STATUS', count: 99 }]);

      const result = await service.getTaskStatusBreakdown('org-1', '7d');

      expect(result).toEqual({ TODO: 0, DOING: 0, DONE: 0 });
    });

    it('loai tru task_id co event task.deleted va project_id co event project.deleted (NOT EXISTS) - Fix 1 22/07/2026', async () => {
      queryMock.mockResolvedValue([]);

      await service.getTaskStatusBreakdown('org-1', '7d');

      const [sql] = queryMock.mock.calls[0];
      expect(sql).toContain("d.event_type = 'task.deleted'");
      expect(sql).toContain("pd.event_type = 'project.deleted'");
    });
  });

  describe('getProjectProgress', () => {
    it('truyen sinceInterval cua range da resolve lam tham so $2', async () => {
      queryMock.mockResolvedValue([]);

      await service.getProjectProgress('org-1', 'quarter');

      const [, params] = queryMock.mock.calls[0];
      expect(params).toEqual(['org-1', '3 months']);
    });

    it('nem BadRequestException voi range khong hop le', async () => {
      await expect(service.getProjectProgress('org-1', 'nope')).rejects.toThrow(BadRequestException);
    });

    // 28/07/2026: KPI theo phong ban - departmentId la tham so $3 khi duoc truyen.
    it('them filter dim_user.department_id lam tham so $3 khi departmentId duoc truyen', async () => {
      queryMock.mockResolvedValue([]);

      await service.getProjectProgress('org-1', '7d', 'dept-1');

      const [sql, params] = queryMock.mock.calls[0];
      expect(sql).toContain("fte.event_type = 'task.assigned'");
      expect(sql).toContain('JOIN dim_user du ON du.user_id = fte.assignee_id');
      expect(sql).toContain('du.department_id = $3');
      expect(params).toEqual(['org-1', '7 days', 'dept-1']);
    });

    it('KHONG co filter dim_user khi khong truyen departmentId', async () => {
      queryMock.mockResolvedValue([]);

      await service.getProjectProgress('org-1', '7d');

      const [sql, params] = queryMock.mock.calls[0];
      expect(sql).not.toContain('dim_user');
      expect(params).toEqual(['org-1', '7 days']);
    });
  });

  describe('getProjectProgress - % hoan thanh theo tung du an va edge case', () => {
    it('tinh dung completionRate cho tung du an va giu nguyen thu tu tra ve tu DB (ORDER BY project_id)', async () => {
      queryMock.mockResolvedValue([
        { project_id: 'p1', tasks_created: 4, tasks_completed: 2 },
        { project_id: 'p2', tasks_created: 3, tasks_completed: 1 },
      ]);

      const result = await service.getProjectProgress('org-1', '7d');

      expect(result).toEqual([
        { projectId: 'p1', tasksCreated: 4, tasksCompleted: 2, completionRate: 50 },
        { projectId: 'p2', tasksCreated: 3, tasksCompleted: 1, completionRate: 33 }, // round(33.33...)
      ]);
    });

    it('tra ve mang rong khi to chuc chua co du an/task nao trong khoang range (khong co du lieu)', async () => {
      queryMock.mockResolvedValue([]);

      const result = await service.getProjectProgress('org-empty', '7d');

      expect(result).toEqual([]);
    });

    it('guard chia cho 0: completionRate = 0 khi mot du an co tasksCreated = 0', async () => {
      queryMock.mockResolvedValue([{ project_id: 'p1', tasks_created: 0, tasks_completed: 0 }]);

      const result = await service.getProjectProgress('org-1', '7d');

      expect(result).toEqual([{ projectId: 'p1', tasksCreated: 0, tasksCompleted: 0, completionRate: 0 }]);
    });

    it('completionRate = 100 khi toan bo task cua du an da DONE', async () => {
      queryMock.mockResolvedValue([{ project_id: 'p1', tasks_created: 5, tasks_completed: 5 }]);

      const result = await service.getProjectProgress('org-1', '30d');

      expect(result[0].completionRate).toBe(100);
    });

    it('loai tru task_id co event task.deleted va project_id co event project.deleted (NOT EXISTS) - Fix 1 22/07/2026', async () => {
      queryMock.mockResolvedValue([]);

      await service.getProjectProgress('org-1', '7d');

      const [sql] = queryMock.mock.calls[0];
      expect(sql).toContain("d.event_type = 'task.deleted'");
      expect(sql).toContain("pd.event_type = 'project.deleted'");
    });
  });

  describe('getTaskTrend / getDocumentActivity / getRecentActivity - anh xa hang DB -> DTO tra ve FE', () => {
    it('getTaskTrend() chuyen bucket sang ISO string va cac cot dem sang number (khong con string tu Postgres)', async () => {
      queryMock.mockResolvedValue([
        { bucket: '2026-07-01T00:00:00.000Z', tasks_created: '2', tasks_completed: '1' },
      ]);

      const result = await service.getTaskTrend('org-1', '7d');

      expect(result).toEqual([{ date: '2026-07-01T00:00:00.000Z', tasksCreated: 2, tasksCompleted: 1 }]);
    });

    it('getDocumentActivity() anh xa filesUploaded/filesShared sang number', async () => {
      queryMock.mockResolvedValue([
        { bucket: '2026-07-01T00:00:00.000Z', files_uploaded: '5', files_shared: '2' },
      ]);

      const result = await service.getDocumentActivity('org-1', '7d');

      expect(result).toEqual([{ date: '2026-07-01T00:00:00.000Z', filesUploaded: 5, filesShared: 2 }]);
    });

    it('getDocumentActivity() nem BadRequestException voi range khong duoc ho tro (vd "quarter")', async () => {
      await expect(service.getDocumentActivity('org-1', 'quarter')).rejects.toThrow(BadRequestException);
    });

    // 23/09/2026: getRecentActivity() gio nhan them callerId/callerPermissions (pham vi hien thi
    // theo cap do - xem describe('getRecentActivity - pham vi hien thi') ben duoi). 2 test nay
    // van giu Org Admin (PERMISSIONS.USER_MANAGE) de khong phai mock them truy van
    // listDepartmentIdsManagedBy(), tap trung dung vao hanh vi anh xa DB -> DTO/LIMIT nhu truoc.
    it('getRecentActivity() tra ve actorId = null va payload = {} khi DB tra null (khong lam sap FE)', async () => {
      queryMock.mockResolvedValue([
        {
          event_id: 'evt-1',
          time: '2026-07-01T00:00:00.000Z',
          event_type: 'task.created',
          producer: 'project-task-service',
          actor_id: null,
          payload: null,
        },
      ]);

      const result = await service.getRecentActivity('org-1', { userId: 'admin-1', permissions: [PERMISSIONS.USER_MANAGE], departmentId: null, dataScope: 'organization' as const });

      expect(result.data).toEqual([
        {
          eventId: 'evt-1',
          time: '2026-07-01T00:00:00.000Z',
          eventType: 'task.created',
          producer: 'project-task-service',
          actorId: null,
          payload: {},
        },
      ]);
      expect(result.scope).toBe('organization');
    });

    it('getRecentActivity() gioi han truy van toi da 20 ban ghi va loc theo organizationId', async () => {
      queryMock.mockResolvedValue([]);

      await service.getRecentActivity('org-1', { userId: 'admin-1', permissions: [PERMISSIONS.USER_MANAGE], departmentId: null, dataScope: 'organization' as const });

      const [sql, params] = queryMock.mock.calls[0];
      expect(sql).toContain('LIMIT 20');
      expect(params).toEqual(['org-1']);
    });
  });

  // 23/09/2026: 3 cap do pham vi hien thi "Hoat dong gan day" (yeu cau nguoi dung - can RO RANG,
  // mirror dung tinh than NotificationsService.resolveVisibleUserIds() ben Notification Service).
  // 08/12/2026: pham vi lay tu vai tro (dataScope) thay vi USER_MANAGE / "co phong ban".
  describe('getRecentActivity - pham vi hien thi theo cap do', () => {
    it('Vai tro toan doanh nghiep - xem toan bo to chuc, KHONG goi listDepartmentIdsManagedBy, KHONG loc actor_id', async () => {
      queryMock.mockResolvedValueOnce([]);

      const result = await service.getRecentActivity('org-1', { userId: 'admin-1', permissions: [PERMISSIONS.USER_MANAGE], departmentId: null, dataScope: 'organization' as const });

      expect(queryMock).toHaveBeenCalledTimes(1);
      const [sql, params] = queryMock.mock.calls[0];
      expect(sql).not.toContain('actor_id =');
      expect(params).toEqual(['org-1']);
      expect(result.scope).toBe('organization');
    });

    it('Vai tro pham vi phong ban - chi loc hoat dong cua CHINH HO + actor thuoc (cac) phong ban trong pham vi', async () => {
      queryMock.mockReset();
      queryMock
        .mockResolvedValueOnce([{ department_id: 'dept-1' }, { department_id: 'dept-2' }]) // listDepartmentIdsManagedBy
        .mockResolvedValueOnce([]); // truy van fact_user_activity chinh

      const result = await service.getRecentActivity('org-1', { userId: 'mgr-1', permissions: [], departmentId: 'dept-1', dataScope: 'department' });

      expect(queryMock).toHaveBeenCalledTimes(2);
      const [, mgrParams] = queryMock.mock.calls[0];
      expect(mgrParams).toEqual(['org-1', 'mgr-1']);
      const [mainSql, mainParams] = queryMock.mock.calls[1];
      expect(mainSql).toContain('actor_id = $2');
      expect(mainSql).toContain('dim_user WHERE department_id = ANY($3::uuid[])');
      expect(mainParams).toEqual(['org-1', 'mgr-1', ['dept-1', 'dept-2']]);
      expect(result.scope).toBe('department');
    });

    it('Vai tro ca nhan (ke ca khi co phong ban) - chi loc hoat dong cua chinh minh, khong tra phong ban', async () => {
      queryMock.mockReset();
      queryMock.mockResolvedValueOnce([]); // truy van fact_user_activity chinh

      const result = await service.getRecentActivity('org-1', { userId: 'emp-1', permissions: [], departmentId: 'dept-1', dataScope: 'self' });

      expect(queryMock).toHaveBeenCalledTimes(1);
      const [mainSql, mainParams] = queryMock.mock.calls[0];
      expect(mainSql).toContain('actor_id = $2');
      expect(mainSql).not.toContain('dim_user');
      expect(result.scope).toBe('self');
      expect(mainParams).toEqual(['org-1', 'emp-1']);
    });
  });

  // 15/10/2026: Inventory Service (Danh muc san pham + Kho) - phan tich xu huong thi truong,
  // Technical_Spec.md muc 22.
  describe('getProductSalesTrend', () => {
    it('truy van daily_product_sales_summary voi interval dung theo range, anh xa dung hinh dang DTO', async () => {
      queryMock.mockResolvedValue([
        { bucket: '2026-10-13T00:00:00.000Z', units_sold: '5', revenue: '125000000.00' },
        { bucket: '2026-10-14T00:00:00.000Z', units_sold: '2', revenue: '50000000.00' },
      ]);

      const result = await service.getProductSalesTrend('org-1', '30d');

      const [sql, params] = queryMock.mock.calls[0];
      expect(sql).toContain('daily_product_sales_summary');
      expect(params).toEqual(['org-1', '30 days']);
      expect(result).toEqual([
        { date: new Date('2026-10-13T00:00:00.000Z').toISOString(), unitsSold: 5, revenue: 125000000 },
        { date: new Date('2026-10-14T00:00:00.000Z').toISOString(), unitsSold: 2, revenue: 50000000 },
      ]);
    });

    it('tra ve mang rong khi chua co giao dich nao trong khoang range', async () => {
      queryMock.mockResolvedValue([]);

      await expect(service.getProductSalesTrend('org-empty', '7d')).resolves.toEqual([]);
    });

    it('nem BadRequestException voi range khong hop le (vd quarter khong duoc ho tro)', async () => {
      await expect(service.getProductSalesTrend('org-1', 'quarter')).rejects.toThrow(BadRequestException);
    });
  });

  describe('getTopProducts', () => {
    it('truy van GROUP BY product_id/category_id, ORDER BY revenue DESC, LIMIT dung tham so', async () => {
      queryMock.mockResolvedValue([
        { product_id: 'prod-1', category_id: 'cat-1', units_sold: '10', revenue: '250000000.00' },
        { product_id: 'prod-2', category_id: 'cat-2', units_sold: '3', revenue: '9000000.00' },
      ]);

      const result = await service.getTopProducts('org-1', '7d', 5);

      const [sql, params] = queryMock.mock.calls[0];
      expect(sql).toContain('ORDER BY revenue DESC');
      expect(params).toEqual(['org-1', '7 days', 5]);
      expect(result).toEqual([
        { productId: 'prod-1', categoryId: 'cat-1', unitsSold: 10, revenue: 250000000 },
        { productId: 'prod-2', categoryId: 'cat-2', unitsSold: 3, revenue: 9000000 },
      ]);
    });

    it('gioi han limit trong khoang [1, 20] - vd truyen 100 bi chan xuong 20', async () => {
      queryMock.mockResolvedValue([]);

      await service.getTopProducts('org-1', '7d', 100);

      const [, params] = queryMock.mock.calls[0];
      expect(params).toEqual(['org-1', '7 days', 20]);
    });

    it('gioi han limit toi thieu 1 - vd truyen 0 hoac am bi nang len 1', async () => {
      queryMock.mockResolvedValue([]);

      await service.getTopProducts('org-1', '7d', -5);

      const [, params] = queryMock.mock.calls[0];
      expect(params).toEqual(['org-1', '7 days', 1]);
    });
  });

  // 26/10/2026: pham vi phong ban cua Manager cho moi KPI (resolveDepartmentScope()).
  describe('resolveDepartmentScope - Manager chi xem so lieu phong ban cua minh', () => {
    const manager = { userId: 'mgr-1', permissions: [PERMISSIONS.ANALYTICS_VIEW], departmentId: 'dept-own', dataScope: 'department' as const };

    it('Vai tro toan doanh nghiep: khong truy van, tra dung bo loc tuy chon (undefined = toan to chuc)', async () => {
      const admin = { ...manager, dataScope: 'organization' as const };
      await expect(service.resolveDepartmentScope('org-1', admin)).resolves.toBeUndefined();
      await expect(service.resolveDepartmentScope('org-1', admin, 'dept-x')).resolves.toBe('dept-x');
      expect(queryMock).not.toHaveBeenCalled();
    });

    it('Manager khong truyen departmentId -> mac dinh phong ban cua minh (JWT)', async () => {
      queryMock.mockResolvedValueOnce([{ department_id: 'dept-managed' }]);
      await expect(service.resolveDepartmentScope('org-1', manager)).resolves.toBe('dept-own');
    });

    it('Manager truyen phong ban minh phu trach -> cho phep; phong ban khac -> 403 DEPARTMENT_SCOPE_FORBIDDEN', async () => {
      queryMock.mockResolvedValue([{ department_id: 'dept-managed' }]);
      await expect(service.resolveDepartmentScope('org-1', manager, 'dept-managed')).resolves.toBe('dept-managed');
      // 08/12/2026: phong con trong pham vi JWT (departmentIds) cung duoc chon.
      await expect(service.resolveDepartmentScope('org-1', { ...manager, departmentIds: ['dept-own', 'dept-con'] }, 'dept-con')).resolves.toBe('dept-con');
      await expect(service.resolveDepartmentScope('org-1', manager, 'dept-other')).rejects.toMatchObject({
        response: expect.objectContaining({ errorCode: 'DEPARTMENT_SCOPE_FORBIDDEN' }),
      });
    });

    it('Manager khong thuoc/khong phu trach phong ban nao -> 403 DEPARTMENT_SCOPE_MISSING', async () => {
      queryMock.mockResolvedValueOnce([]);
      await expect(service.resolveDepartmentScope('org-1', { ...manager, departmentId: null })).rejects.toMatchObject({
        response: expect.objectContaining({ errorCode: 'DEPARTMENT_SCOPE_MISSING' }),
      });
    });
  });

  describe('loc phong ban cho cac bieu do truoc day chi co so toan to chuc', () => {
    it('getTaskTrend(departmentId): quet fact_task_events + loc assignee thuoc phong ban, bucket ngay/tuan', async () => {
      queryMock.mockResolvedValue([{ bucket: '2026-10-01T00:00:00.000Z', tasks_created: '3', tasks_completed: '1' }]);

      const result = await service.getTaskTrend('org-1', 'quarter', 'dept-1');

      const [sql, params] = queryMock.mock.calls[0];
      expect(sql).toContain('FROM fact_task_events t');
      expect(sql).toContain('du.department_id = $4');
      expect(params).toEqual(['org-1', '3 months', '1 week', 'dept-1']);
      expect(result).toEqual([{ date: '2026-10-01T00:00:00.000Z', tasksCreated: 3, tasksCompleted: 1 }]);
    });

    it('getDocumentActivity/getProductSalesTrend/getTopProducts(departmentId): loc actor_id thuoc phong ban tren bang fact tho', async () => {
      queryMock.mockResolvedValue([]);

      await service.getDocumentActivity('org-1', '7d', 'dept-1');
      await service.getProductSalesTrend('org-1', '30d', 'dept-1');
      await service.getTopProducts('org-1', '7d', 5, 'dept-1');

      const [docSql, docParams] = queryMock.mock.calls[0];
      const [salesSql, salesParams] = queryMock.mock.calls[1];
      const [topSql, topParams] = queryMock.mock.calls[2];
      expect(docSql).toContain('FROM fact_document_events');
      expect(docParams).toEqual(['org-1', '7 days', 'dept-1']);
      expect(salesSql).toContain('FROM fact_product_sales');
      expect(salesParams).toEqual(['org-1', '30 days', 'dept-1']);
      expect(topSql).toContain('department_id = $4');
      expect(topParams).toEqual(['org-1', '7 days', 5, 'dept-1']);
    });

    it('getDrillDown scope=project cho Manager: chi dem task giao cho phong ban cua Manager', async () => {
      queryMock
        .mockResolvedValueOnce([]) // listDepartmentIdsManagedBy
        .mockResolvedValueOnce([{ total_tasks: '2', not_done_tasks: '1', overdue_tasks: '0' }])
        .mockResolvedValueOnce([]);

      const result = await service.getDrillDown('org-1', 'project', 'proj-1', '30d', { userId: 'mgr-1', permissions: [], departmentId: 'dept-own', dataScope: 'department' });

      const [sql, params] = queryMock.mock.calls[1];
      expect(sql).toContain('du.department_id = ANY($4::uuid[])');
      expect(params).toEqual(['org-1', '30 days', 'proj-1', ['dept-own']]);
      expect(result.totalTasks).toBe(2);
    });

    it('getDrillDown scope=department ngoai pham vi -> 403 DRILL_DOWN_SCOPE_FORBIDDEN', async () => {
      queryMock.mockResolvedValueOnce([]);
      await expect(service.getDrillDown('org-1', 'department', 'dept-other', '30d', { userId: 'mgr-1', permissions: [], departmentId: 'dept-own', dataScope: 'department' })).rejects.toMatchObject({
        response: expect.objectContaining({ errorCode: 'DRILL_DOWN_SCOPE_FORBIDDEN' }),
      });
    });
  });
});
