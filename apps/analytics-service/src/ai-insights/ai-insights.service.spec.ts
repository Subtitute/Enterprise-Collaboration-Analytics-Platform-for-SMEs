import { ConfigService } from '@nestjs/config';
import { AiInsightsService, buildRuleInsights } from './ai-insights.service';
import { AnalyticsService } from '../analytics/analytics.service';

/**
 * 22/09/2026: insight co cau truc. 11/12/2026: viet lai cho phan tich nen - buildInsights() goi LLM qua
 * llm-providers.ts (mock `global.fetch` cho Gemini/Groq REST), khong co khoa hoac moi nha cung cap loi thi
 * dung nhan xet theo quy tac; bo cache va loi "chua cau hinh".
 */
describe('AiInsightsService', () => {
  let service: AiInsightsService;
  let analyticsServiceMock: {
    getSummary: jest.Mock;
    getProjectProgress: jest.Mock;
    listActiveDepartmentIds: jest.Mock;
  };
  let config: Record<string, string | undefined>;
  let fetchMock: jest.Mock;

  const ORG_SUMMARY = { totalTasksCreated: 40, totalTasksCompleted: 28, completionRate: 70, newDocumentsThisWeek: 2, activeUsersLast7Days: 10 };
  const DEPT_SUMMARY_LOW = { totalTasksCreated: 10, totalTasksCompleted: 2, completionRate: 20, newDocumentsThisWeek: 0, activeUsersLast7Days: 2 };
  const DEPT_SUMMARY_EMPTY = { totalTasksCreated: 0, totalTasksCompleted: 0, completionRate: 0, newDocumentsThisWeek: 0, activeUsersLast7Days: 0 };
  const PROJECTS = [{ projectId: 'p-1', tasksCreated: 8, tasksCompleted: 6, completionRate: 75 }];

  function httpResponse(body: unknown, status = 200) {
    return { status, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) };
  }
  const geminiResponse = (text: string) => httpResponse({ candidates: [{ content: { parts: [{ text }] } }] });
  const groqResponse = (text: string) => httpResponse({ choices: [{ message: { content: text } }] });

  const VALID_INSIGHT_JSON = JSON.stringify([
    { itemIndex: 1, severity: 'warning', metric: 'completion_rate', headline: 'Tỷ lệ hoàn thành thấp hơn đáng kể.', detail: 'Chi tiết.', recommendation: 'Xem lại phân bổ nhân sự.' },
  ]);
  const promptOf = (call: unknown[]) =>
    JSON.parse((call[1] as RequestInit).body as string).contents[0].parts[0].text as string;

  beforeEach(() => {
    analyticsServiceMock = {
      getSummary: jest.fn().mockImplementation((_org: string, _range: string, departmentId?: string) => {
        if (departmentId === 'dept-empty') return Promise.resolve(DEPT_SUMMARY_EMPTY);
        if (departmentId) return Promise.resolve(DEPT_SUMMARY_LOW);
        return Promise.resolve(ORG_SUMMARY);
      }),
      getProjectProgress: jest.fn().mockResolvedValue(PROJECTS),
      listActiveDepartmentIds: jest.fn().mockResolvedValue(['dept-1']),
    };
    config = { 'gemini.apiKey': 'fake-gemini-key', 'gemini.model': 'gemini-flash-latest' };
    fetchMock = jest.fn().mockResolvedValue(geminiResponse(VALID_INSIGHT_JSON));
    global.fetch = fetchMock as unknown as typeof fetch;

    service = new AiInsightsService(
      analyticsServiceMock as unknown as AnalyticsService,
      { get: jest.fn((key: string) => config[key]) } as unknown as ConfigService,
    );
  });

  it('quet toan to chuc + phong ban dang hoat dong + top du an trong 30 ngay, bo qua phong ban rong', async () => {
    analyticsServiceMock.listActiveDepartmentIds.mockResolvedValueOnce(['dept-1', 'dept-empty']);

    await service.buildInsights('org-1', undefined, [], true);

    const prompt = promptOf(fetchMock.mock.calls[0]);
    expect(analyticsServiceMock.getSummary).toHaveBeenCalledWith('org-1', '30d');
    expect(prompt).toContain('[0] Phạm vi: toàn tổ chức');
    expect(prompt).toContain('[1] Phạm vi: phòng ban');
    expect(prompt).toContain('[2] Phạm vi: dự án');
    expect(prompt).not.toContain('[3]');
  });

  it('gan scope/evidence TU DU LIEU THAT cua candidate va ghi nha cung cap da viet nhan xet', async () => {
    const result = await service.buildInsights('org-1', undefined, [], true);

    expect(result.source).toBe('gemini');
    expect(result.insights).toHaveLength(1);
    expect(result.insights[0]).toMatchObject({
      scope: 'department',
      scopeId: 'dept-1',
      severity: 'warning',
      headline: 'Tỷ lệ hoàn thành thấp hơn đáng kể.',
      evidence: { value: 20, comparisonValue: 70, unit: 'percent' },
    });
    expect(result.candidates).toHaveLength(3);
  });

  it('bo qua muc co itemIndex khong hop le va boc tach code fence', async () => {
    fetchMock.mockResolvedValueOnce(
      geminiResponse(
        '```json\n' +
          JSON.stringify([
            { itemIndex: 99, severity: 'warning', metric: 'x', headline: 'Muc khong ton tai.', detail: 'x', recommendation: null },
            { itemIndex: 1, severity: 'info', metric: 'completion_rate', headline: 'Hop le.', detail: 'x', recommendation: null },
          ]) +
          '\n```',
      ),
    );

    const result = await service.buildInsights('org-1', undefined, [], true);

    expect(result.insights.map((i) => i.headline)).toEqual(['Hop le.']);
  });

  it('chuyen sang nha cung cap ke tiep theo LLM_PROVIDER_ORDER khi nha cung cap truoc tra JSON sai hoac loi HTTP', async () => {
    config['groq.apiKey'] = 'fake-groq-key';
    config['llm.providerOrder'] = 'groq,gemini';
    fetchMock.mockResolvedValueOnce(httpResponse('qua tai', 503)).mockResolvedValueOnce(geminiResponse(VALID_INSIGHT_JSON));

    const result = await service.buildInsights('org-1', undefined, [], true);

    expect(fetchMock.mock.calls[0][0]).toContain('api.groq.com');
    expect(fetchMock.mock.calls[1][0]).toContain('generativelanguage.googleapis.com');
    expect(result.source).toBe('gemini');
  });

  it('moi nha cung cap deu that bai -> nhan xet theo quy tac, khong nem loi', async () => {
    config['groq.apiKey'] = 'fake-groq-key';
    fetchMock.mockResolvedValueOnce(geminiResponse('khong phai JSON')).mockResolvedValueOnce(groqResponse('[]'));

    const result = await service.buildInsights('org-1', undefined, [], true);

    expect(result.source).toBe('rules');
    expect(result.insights[0]).toMatchObject({ scopeId: 'dept-1', severity: 'critical' });
  });

  it('khong co khoa AI hoac useLlm=false -> khong goi mang, dung quy tac', async () => {
    config = {};
    expect(service.hasLlm()).toBe(false);
    const noKey = await service.buildInsights('org-1', undefined, [], true);
    config = { 'gemini.apiKey': 'k' };
    const rulesOnly = await service.buildInsights('org-1', undefined, [], false);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(noKey.source).toBe('rules');
    expect(rulesOnly.source).toBe('rules');
  });

  it('kem boi canh bat thuong (tu ml.events) vao prompt', async () => {
    await service.buildInsights(
      'org-1',
      undefined,
      [{ metrics: { totalTasks: 5, completionRate: 10, overdueTasks: 4, attendanceRate: 60 }, topDeviation: { metric: 'completionRate', value: 10, teamAverage: 70, direction: 'down' } }],
      true,
    );

    expect(promptOf(fetchMock.mock.calls[0])).toContain('tỷ lệ hoàn thành công việc = 10, thấp hơn trung bình đội nhóm (70)');
  });

  it('pham vi phong ban: [0] la phong ban, du an loc theo phong ban, khong quet toan to chuc', async () => {
    const result = await service.buildInsights('org-1', 'dept-1', [], false);

    expect(analyticsServiceMock.getSummary).toHaveBeenCalledWith('org-1', '30d', 'dept-1');
    expect(analyticsServiceMock.listActiveDepartmentIds).not.toHaveBeenCalled();
    expect(analyticsServiceMock.getProjectProgress).toHaveBeenCalledWith('org-1', '30d', 'dept-1');
    expect(result.candidates[0]).toEqual({ scope: 'department', scopeId: 'dept-1', completionRate: 20 });
  });
});

describe('buildRuleInsights', () => {
  const candidate = (scope: 'organization' | 'department' | 'project', scopeId: string | null, created: number, done: number) => ({
    scope,
    scopeId,
    totalTasksCreated: created,
    totalTasksCompleted: done,
    completionRate: created ? Math.round((done / created) * 1000) / 10 : 0,
  });

  it('chon pham vi lech moc nhieu nhat, nghiem trong truoc, bo qua pham vi qua it viec', () => {
    const insights = buildRuleInsights([
      candidate('organization', null, 40, 28), // 70%
      candidate('department', 'd-low', 10, 3), // 30% -> lech -40 -> critical
      candidate('department', 'd-mid', 10, 5), // 50% -> lech -20 -> warning
      candidate('project', 'p-high', 10, 9), // 90% -> lech +20 -> info
      candidate('project', 'p-tiny', 2, 0), // qua it viec
    ]);

    expect(insights.map((i) => [i.scopeId, i.severity])).toEqual([
      ['d-low', 'critical'],
      ['d-mid', 'warning'],
      ['p-high', 'info'],
    ]);
    expect(insights[0]).toMatchObject({
      headline: 'Tỷ lệ hoàn thành thấp hơn mức chung 40 điểm',
      evidence: { value: 30, comparisonValue: 70, comparisonScope: 'organization' },
      actionPlan: null,
    });
  });

  it('moc thap duoi 50% thi canh bao chinh moc; khong co gi noi bat thi 1 muc tom tat', () => {
    expect(buildRuleInsights([candidate('organization', null, 10, 4)])[0]).toMatchObject({
      scope: 'organization',
      severity: 'warning',
      evidence: { value: 40, comparisonValue: null },
    });
    expect(buildRuleInsights([candidate('organization', null, 0, 0)])).toEqual([
      expect.objectContaining({ severity: 'info', headline: 'Chưa có công việc mới trong 30 ngày gần nhất' }),
    ]);
  });
});
