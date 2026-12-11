import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AnalyticsService } from '../analytics/analytics.service';
import { buildLlmProviders, completeWithFallback } from '../llm/llm-providers';

export type InsightSeverity = 'critical' | 'warning' | 'info';
export type InsightScope = 'organization' | 'department' | 'project';

/**
 * 24/09/2026: Layer 5 Recommendation Engine - mo rong tinh nang "Nhan xet AI" da co (khong xay
 * lai) de tich hop them ket qua Layer 3 Anomaly Detection (apps/ml-service) vao CUNG 1 prompt/1
 * lan goi LLM da co san. Cung nguyen tac "AI KHONG BAO GIO tu tinh so lieu" - actionPlan la VAN
 * BAN dinh tinh (hanh dong/ly do/tac dong ky vong), khong mang theo so lieu moi nao AI tu bia.
 */
export type ActionPlanPriority = 'high' | 'medium' | 'low';

export interface ActionPlanItem {
  action: string;
  priority: ActionPlanPriority;
  reason: string;
  expectedEffect: string;
  effort: string;
}

/**
 * 24/09/2026: du lieu 1 truong hop bi gan co bat thuong tu POST /ml/anomalies (apps/ml-service) -
 * frontend da tu goi endpoint do rieng (analytics-service KHONG duoc phep goi HTTP noi bo sang
 * service khac - database-per-service) va truyen ket qua vao day de lam giau prompt. CO Y bo
 * userId khoi kieu du lieu nay (chi giu topDeviation) - xem buildAnomalyContext(): prompt gui cho
 * AI KHONG mang danh tinh cu the, tranh AI "bia" ten/nhac lai UUID tho trong van ban tra ve.
 * 11/12/2026: nay lay tu ket qua ml-service phat qua ml.events (live-analysis/), khong con do frontend gui len.
 */
export interface AnomalyInput {
  metrics: { totalTasks: number; completionRate: number; overdueTasks: number; attendanceRate: number };
  topDeviation: { metric: string; value: number; teamAverage: number; direction: 'down' | 'up' };
}

export interface StructuredInsight {
  scope: InsightScope;
  /** null khi scope='organization'. UUID tho (department/project) - frontend tu resolve ten qua API rieng, cung quy uoc voi ProjectProgress.projectId (analytics.service.ts). */
  scopeId: string | null;
  severity: InsightSeverity;
  /** Ten chi so tieng Anh khong dau (vd 'completion_rate') - dung lam key icon/mau o frontend, khong hien thi truc tiep. */
  metric: string;
  headline: string;
  detail: string;
  recommendation: string | null;
  /** 24/09/2026: null khi AI khong de xuat gi them (binh thuong) HOAC khi request khong kem du
   *  lieu bat thuong. 11/12/2026: chi AI dien (kem ket qua bat thuong tu ml.events), nhan xet theo quy tac luon null. */
  actionPlan: ActionPlanItem | null;
  evidence: {
    value: number;
    /** null khi scope='organization' (khong co gi de so sanh) - nguoc lai la completionRate cua toan to chuc, TU BACKEND TINH (khong lay tu AI) de dam bao chinh xac. */
    comparisonValue: number | null;
    /** 26/10/2026: moc so sanh cua comparisonValue - 'organization' (Org Admin) hoac 'department' (Manager chi quet phong ban minh, khong lo so lieu toan to chuc); null khi comparisonValue null. */
    comparisonScope: InsightScope | null;
    unit: 'percent';
  };
}

/** 1 "ung vien" da duoc AI xet duyet (du duoc chon lam insight hay khong) - dung de FRONTEND ve
 *  bieu do so sanh TOAN BO pham vi da quet (khong chi 2-4 muc duoc chon), giup nguoi xem thay ro
 *  AI da can nhac tren nen du lieu day du, khong chi 1 vai con so rieng le tu chon san. */
export interface AiInsightCandidateSummary {
  scope: InsightScope;
  scopeId: string | null;
  completionRate: number;
}

export interface AiInsightsResult {
  range: string;
  generatedAt: string;
  /** 11/12/2026: nha cung cap AI da viet nhan xet ('claude' | 'gemini' | 'groq' | 'openai') hoac 'rules'. */
  source: string;
  insights: StructuredInsight[];
  candidates: AiInsightCandidateSummary[];
}

interface Candidate {
  scope: InsightScope;
  scopeId: string | null;
  totalTasksCreated: number;
  totalTasksCompleted: number;
  completionRate: number;
}

/** 1 muc AI chon ra tu danh sach candidate - CHI mang phan dinh tinh (van ban) + itemIndex de doi
 *  chieu nguoc lai candidate; KHONG mang so lieu (so lieu do BACKEND gan vao sau, xem attachEvidence()). */
interface RawLlmInsight {
  itemIndex: number;
  severity: InsightSeverity;
  metric: string;
  headline: string;
  detail: string;
  recommendation: string | null;
  /** 24/09/2026: TUY CHON - chi AI dien khi prompt co kem boi canh bat thuong (xem
   *  buildAnomalyContext()). undefined/thieu truong duoc coi la null, khong phai loi. */
  actionPlan?: ActionPlanItem | null;
}

// 11/12/2026: phan tich nen (live-analysis/) thay nut "Tao nhan xet AI" + cache 30 phut - ban nhan xet moi nhat luu
// trong analysis_snapshots va duoc lam moi khi co du lieu moi, cua so co dinh 30 ngay. Bo cache Gemini/Groq rieng.
export const ANALYSIS_RANGE = '30d';
// Chay nen nen chap nhan cho lau hon luc nguoi dung bam nut truoc day.
const AI_PROVIDER_TIMEOUT_MS = 30000;

// 22/09/2026: gioi han so candidate quet (giu prompt gon, chi phi/do tre du doan) va so insight
// hien thi toi da (giu giao dien gon, dung "vai tro dieu huong su chu y" cua tinh nang - khong
// phai liet ke moi thu).
const MAX_DEPARTMENT_CANDIDATES = 8;
const MAX_PROJECT_CANDIDATES = 3;
const MAX_INSIGHTS = 4;
// 11/12/2026: nhan xet theo quy tac khi khong co khoa AI - pham vi it nhat 3 viec moi, lech moc tu 15 diem % tro len
// la dang chu y, tu 30 diem la nghiem trong.
const RULE_MIN_TASKS = 3;
const RULE_WARNING_GAP = 15;
const RULE_CRITICAL_GAP = 30;

const RANGE_LABELS: Record<string, string> = {
  '7d': '7 ngày gần nhất',
  '30d': '30 ngày gần nhất',
  quarter: 'quý gần nhất',
};

/**
 * 22/09/2026: thiet ke lai tinh nang "Nhan xet AI" (truoc do: 1 doan van tu do, frontend phai
 * regex-tach thanh 3 gach dau dong "Diem sang/Rui ro/Khuyen nghi" - xem AnalyticsPage.tsx ban cu)
 * thanh 1 bo INSIGHT CO CAU TRUC: AI chi dong vai tro PHAN LOAI/XEP HANG (chon 2-4 muc DANG CHU Y
 * NHAT trong toi da ~13 "ung vien" - toan to chuc + tung phong ban + top du an), KHONG con tu do
 * viet 1 bai van dai. Moi insight gan voi 1 CARD rieng o frontend (thay vi 1 khoi van ban), co
 * severity/scope ro rang de ve giao dien truc quan hon nhieu so voi doc 1 doan van.
 *
 * Nguyen tac quan trong: AI KHONG BAO GIO tu tinh/tra ve so lieu (evidence.value/comparisonValue) -
 * cac gia tri nay BACKEND tu gan vao TU DU LIEU THAT cua candidate duoc chon (xem attachEvidence()),
 * AI chi tra ve itemIndex (de doi chieu) + phan van ban dinh tinh (headline/detail/recommendation).
 * Day la diem khac biet cot loi voi ban thiet ke cu: AI khong con "tinh toan ho" so lieu tu du lieu
 * tho gui kem prompt, ma CHI xep hang/dien giai so lieu BACKEND DA TINH SAN - loai bo hoan toan rui
 * ro AI "bia" hoac tinh sai con so hien thi cho nguoi dung.
 *
 * 11/12/2026: AI (Claude/Gemini/Groq/ChatGPT theo LLM_PROVIDER_ORDER) chi la lop dien giai - khong co khoa
 * hoac moi nha cung cap deu loi thi buildRuleInsights() chon muc dang chu y theo nguong co dinh, cung dinh
 * dang StructuredInsight nen giao dien khong doi.
 */
@Injectable()
export class AiInsightsService {
  private readonly logger = new Logger(AiInsightsService.name);

  constructor(
    private readonly analyticsService: AnalyticsService,
    private readonly configService: ConfigService,
  ) {}

  hasLlm(): boolean {
    return buildLlmProviders(this.configService, 'analysis').length > 0;
  }

  /**
   * 11/12/2026: tao ban nhan xet cho 1 pham vi (to chuc, hoac phong ban voi Manager). `anomalies` la ket qua
   * phat hien bat thuong ml-service da phat qua ml.events (truoc day frontend tu goi roi gui kem). `useLlm`
   * false = chi theo quy tac (lan xem dau tien can tra ngay, ban AI lam sau o nen).
   */
  async buildInsights(
    organizationId: string,
    scopeDepartmentId: string | undefined,
    anomalies: AnomalyInput[],
    useLlm: boolean,
  ): Promise<AiInsightsResult> {
    const candidates = await this.buildCandidates(organizationId, ANALYSIS_RANGE, scopeDepartmentId);
    const summary = candidates.map((c) => ({ scope: c.scope, scopeId: c.scopeId, completionRate: c.completionRate }));
    const providers = useLlm ? buildLlmProviders(this.configService, 'analysis') : [];
    if (providers.length > 0) {
      try {
        const prompt = buildStructuredPrompt(ANALYSIS_RANGE, candidates, anomalies);
        const { provider, value } = await completeWithFallback(providers, prompt, AI_PROVIDER_TIMEOUT_MS, (text) => {
          const insights = attachEvidence(parseInsightsJson(text), candidates);
          if (insights.length === 0) throw new Error('Khong muc nao khop danh sach ung vien');
          return insights;
        });
        return { range: ANALYSIS_RANGE, generatedAt: new Date().toISOString(), source: provider, insights: value, candidates: summary };
      } catch (err) {
        this.logger.warn(`Nhan xet bang AI that bai, dung nhan xet theo quy tac: ${(err as Error).message}`);
      }
    }
    return {
      range: ANALYSIS_RANGE,
      generatedAt: new Date().toISOString(),
      source: 'rules',
      insights: buildRuleInsights(candidates),
      candidates: summary,
    };
  }

  /**
   * 22/09/2026: "menu" ung vien cho AI xep hang - [0] LUON la toan to chuc (dung lam moc so sanh
   * cho evidence.comparisonValue cua moi muc khac), tiep theo la tung phong ban DANG CO HOAT DONG
   * trong khoang thoi gian (bo qua phong ban rong - khong co gi de nhan xet), cuoi cung la top du
   * an theo so cong viec tao moi (du an "song dong" nhat, nhieu du lieu de danh gia nhat).
   */
  private async buildCandidates(organizationId: string, range: string, scopeDepartmentId?: string): Promise<Candidate[]> {
    // 26/10/2026: pham vi phong ban (Manager) - [0] la chinh phong ban (moc so sanh), tiep theo la
    // top du an chi tinh task cua phong ban; KHONG quet toan to chuc hay phong ban khac.
    if (scopeDepartmentId) {
      const deptSummary = await this.analyticsService.getSummary(organizationId, range, scopeDepartmentId);
      const deptProjects = await this.analyticsService.getProjectProgress(organizationId, range, scopeDepartmentId);
      return [
        {
          scope: 'department',
          scopeId: scopeDepartmentId,
          totalTasksCreated: deptSummary.totalTasksCreated,
          totalTasksCompleted: deptSummary.totalTasksCompleted,
          completionRate: deptSummary.completionRate,
        },
        ...[...deptProjects]
          .sort((a, b) => b.tasksCreated - a.tasksCreated)
          .slice(0, MAX_PROJECT_CANDIDATES)
          .map((project) => ({
            scope: 'project' as const,
            scopeId: project.projectId,
            totalTasksCreated: project.tasksCreated,
            totalTasksCompleted: project.tasksCompleted,
            completionRate: project.completionRate,
          })),
      ];
    }

    const orgSummary = await this.analyticsService.getSummary(organizationId, range);
    const candidates: Candidate[] = [
      {
        scope: 'organization',
        scopeId: null,
        totalTasksCreated: orgSummary.totalTasksCreated,
        totalTasksCompleted: orgSummary.totalTasksCompleted,
        completionRate: orgSummary.completionRate,
      },
    ];

    const departmentIds = (await this.analyticsService.listActiveDepartmentIds(organizationId)).slice(
      0,
      MAX_DEPARTMENT_CANDIDATES,
    );
    const departmentSummaries = await Promise.all(
      departmentIds.map((id) => this.analyticsService.getSummary(organizationId, range, id)),
    );
    departmentIds.forEach((departmentId, i) => {
      const summary = departmentSummaries[i];
      if (summary.totalTasksCreated === 0) return; // khong co hoat dong trong khoang - khong co gi de nhan xet.
      candidates.push({
        scope: 'department',
        scopeId: departmentId,
        totalTasksCreated: summary.totalTasksCreated,
        totalTasksCompleted: summary.totalTasksCompleted,
        completionRate: summary.completionRate,
      });
    });

    const projects = await this.analyticsService.getProjectProgress(organizationId, range);
    const topProjects = [...projects].sort((a, b) => b.tasksCreated - a.tasksCreated).slice(0, MAX_PROJECT_CANDIDATES);
    for (const project of topProjects) {
      candidates.push({
        scope: 'project',
        scopeId: project.projectId,
        totalTasksCreated: project.tasksCreated,
        totalTasksCompleted: project.tasksCompleted,
        completionRate: project.completionRate,
      });
    }

    return candidates;
  }
}

/**
 * 11/12/2026: gan so lieu THAT cua candidate vao muc AI chon (tach tu generateInsights() cu) - AI khong bao gio tu
 * dua so lieu; itemIndex khong ton tai thi bo qua muc do.
 */
function attachEvidence(rawInsights: RawLlmInsight[], candidates: Candidate[]): StructuredInsight[] {
  // 26/10/2026: candidates[0] la MOC so sanh (toan to chuc voi Org Admin, phong ban voi Manager).
  const base = candidates[0];
  const insights: StructuredInsight[] = [];
  for (const raw of rawInsights) {
    const candidate = candidates[raw.itemIndex];
    if (!candidate) continue;
    insights.push(toInsight(candidate, base, raw.severity, raw.headline, raw.detail, raw.recommendation, raw.metric, raw.actionPlan ?? null));
    if (insights.length >= MAX_INSIGHTS) break;
  }
  return insights;
}

function toInsight(
  candidate: Candidate,
  base: Candidate,
  severity: InsightSeverity,
  headline: string,
  detail: string,
  recommendation: string | null,
  metric = 'completion_rate',
  actionPlan: ActionPlanItem | null = null,
): StructuredInsight {
  const isBase = candidate === base;
  return {
    scope: candidate.scope,
    scopeId: candidate.scopeId,
    severity,
    metric,
    headline,
    detail,
    recommendation,
    actionPlan,
    evidence: {
      value: candidate.completionRate,
      comparisonValue: isBase ? null : base.completionRate,
      comparisonScope: isBase ? null : base.scope,
      unit: 'percent',
    },
  };
}

const SEVERITY_ORDER: Record<InsightSeverity, number> = { critical: 0, warning: 1, info: 2 };

/**
 * 11/12/2026: nhan xet theo quy tac (khong can AI): ty le hoan thanh cua moc (< 50% canh bao, >= 80% ghi nhan) va
 * cac pham vi lech moc tu RULE_WARNING_GAP diem tro len, lech nhieu nhat truoc. Van ban tieng Viet, khong neu ten
 * (giao dien tu hien ten pham vi qua scopeId).
 */
export function buildRuleInsights(candidates: Candidate[]): StructuredInsight[] {
  const base = candidates[0];
  const baseDetail = `Hoàn thành ${base.totalTasksCompleted}/${base.totalTasksCreated} công việc tạo mới trong 30 ngày gần nhất.`;
  const picked: StructuredInsight[] = [];
  if (base.totalTasksCreated >= RULE_MIN_TASKS && base.completionRate < 50) {
    picked.push(toInsight(base, base, 'warning', `Tỷ lệ hoàn thành chung mới đạt ${base.completionRate}%`, baseDetail, 'Ưu tiên đóng các việc sắp đến hạn và xem lại kế hoạch tuần.'));
  } else if (base.totalTasksCreated >= RULE_MIN_TASKS && base.completionRate >= 80) {
    picked.push(toInsight(base, base, 'info', `Tỷ lệ hoàn thành chung đạt ${base.completionRate}%`, baseDetail, null));
  }

  const gaps = candidates
    .slice(1)
    .filter((c) => c.totalTasksCreated >= RULE_MIN_TASKS)
    .map((c) => ({ c, gap: Math.round((c.completionRate - base.completionRate) * 10) / 10 }))
    .filter(({ gap }) => Math.abs(gap) >= RULE_WARNING_GAP)
    .sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
  for (const { c, gap } of gaps) {
    if (picked.length >= MAX_INSIGHTS) break;
    const detail = `Hoàn thành ${c.totalTasksCompleted}/${c.totalTasksCreated} công việc tạo mới trong 30 ngày (${c.completionRate}%), mức chung là ${base.completionRate}%.`;
    picked.push(
      gap < 0
        ? toInsight(c, base, gap <= -RULE_CRITICAL_GAP ? 'critical' : 'warning', `Tỷ lệ hoàn thành thấp hơn mức chung ${-gap} điểm`, detail, 'Rà soát khối lượng việc và các việc đang bị chặn, cân nhắc phân bổ lại người.')
        : toInsight(c, base, 'info', `Tỷ lệ hoàn thành cao hơn mức chung ${gap} điểm`, detail, null),
    );
  }

  if (picked.length === 0) {
    const headline = base.totalTasksCreated > 0 ? `Tiến độ ổn định, hoàn thành ${base.completionRate}%` : 'Chưa có công việc mới trong 30 ngày gần nhất';
    picked.push(toInsight(base, base, 'info', headline, baseDetail, null));
  }
  return picked.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

/**
 * 22/09/2026: parse + validate phan hoi AI thanh mang RawLlmInsight[] - CA 2 nha cung cap (Gemini/
 * Groq) thinh thoang boc ket qua JSON trong markdown code fence (```json ... ```) du prompt yeu
 * cau "khong kem markdown", nen luon thu boc tach truoc khi JSON.parse(). Loc bo tung phan tu
 * KHONG hop le (thay vi nem loi toan bo mang) - 1 phan tu sai dinh dang khong nen huy hoai ca 3
 * phan tu con lai hop le. Nem loi (11/12/2026: completeWithFallback() thu nha cung cap ke tiep)
 * CHI khi KHONG CON phan tu hop le nao sau khi loc.
 */
function parseInsightsJson(text: string): RawLlmInsight[] {
  const stripped = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(stripped);
  } catch {
    throw new Error(`Phan hoi AI khong phai JSON hop le: ${stripped.slice(0, 200)}`);
  }

  if (!Array.isArray(parsed)) {
    throw new Error('Phan hoi AI khong phai mot mang JSON');
  }

  const VALID_SEVERITIES = new Set(['critical', 'warning', 'info']);
  const validated: RawLlmInsight[] = [];
  for (const item of parsed) {
    if (
      item &&
      typeof item === 'object' &&
      typeof (item as Record<string, unknown>).itemIndex === 'number' &&
      typeof (item as Record<string, unknown>).severity === 'string' &&
      VALID_SEVERITIES.has((item as Record<string, unknown>).severity as string) &&
      typeof (item as Record<string, unknown>).metric === 'string' &&
      ((item as Record<string, unknown>).metric as string).trim().length > 0 &&
      typeof (item as Record<string, unknown>).headline === 'string' &&
      ((item as Record<string, unknown>).headline as string).trim().length > 0 &&
      typeof (item as Record<string, unknown>).detail === 'string' &&
      ((item as Record<string, unknown>).detail as string).trim().length > 0 &&
      ((item as Record<string, unknown>).recommendation === null ||
        typeof (item as Record<string, unknown>).recommendation === 'string')
    ) {
      // 24/09/2026: "actionPlan" la TRUONG TUY CHON (chi xuat hien khi prompt kem boi canh bat
      // thuong) - loc rieng, KHONG lam hong ca insight (severity/headline/detail van hop le) chi
      // vi actionPlan dien sai dinh dang; chuan hoa ve null neu khong hop le/vang mat thay vi nem
      // loi ca item, mirror tinh than "bo qua muc khong hop le, khong huy hoai ca mang" cua ham nay.
      (item as Record<string, unknown>).actionPlan = validateActionPlan((item as Record<string, unknown>).actionPlan);
      validated.push(item as unknown as RawLlmInsight);
    }
  }

  if (validated.length === 0) {
    throw new Error('Khong co insight hop le nao trong phan hoi AI');
  }
  return validated;
}

const VALID_ACTION_PLAN_PRIORITIES = new Set(['high', 'medium', 'low']);

function validateActionPlan(raw: unknown): ActionPlanItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.action === 'string' &&
    r.action.trim().length > 0 &&
    typeof r.priority === 'string' &&
    VALID_ACTION_PLAN_PRIORITIES.has(r.priority) &&
    typeof r.reason === 'string' &&
    r.reason.trim().length > 0 &&
    typeof r.expectedEffect === 'string' &&
    r.expectedEffect.trim().length > 0 &&
    typeof r.effort === 'string' &&
    r.effort.trim().length > 0
  ) {
    return r as unknown as ActionPlanItem;
  }
  return null;
}

/**
 * 22/09/2026: prompt YEU CAU JSON THUAN (khong phai 1 doan van tu do nhu ban thiet ke cu) - dan
 * ro rang schema tung truong + 1 vi du dinh dang. Nhac lai NHIEU LAN "KHONG duoc neu ten rieng"
 * trong headline/detail vi AI KHONG BIET ten that cua phong ban/du an (chi thay itemIndex an
 * danh) - frontend se tu resolve ten qua scopeId sau khi nhan phan hoi (cung quy uoc voi
 * ProjectProgress.projectId, xem StructuredInsight).
 */
/**
 * 24/09/2026: Layer 5 - tom tat cac truong hop bi gan co bat thuong (POST /ml/anomalies) thanh
 * VAN BAN boi canh cho prompt. CO Y KHONG dua userId/danh tinh vao day (xem AnomalyInput) - AI chi
 * thay "co bao nhieu truong hop, lech chi so gi, lech bao nhieu" o muc TONG QUAN, khong biet la
 * ai, giu dung nguyen tac "AI khong tiep xuc du lieu ca nhan chi tiet ngoai muc can thiet".
 */
function buildAnomalyContext(anomalies: AnomalyInput[]): string {
  if (anomalies.length === 0) return '';

  const metricLabel: Record<string, string> = {
    completionRate: 'tỷ lệ hoàn thành công việc',
    overdueTasks: 'số công việc quá hạn',
    attendanceRate: 'tỷ lệ chấm công',
  };
  const lines = anomalies
    .map((a, i) => {
      const label = metricLabel[a.topDeviation.metric] ?? a.topDeviation.metric;
      const directionLabel = a.topDeviation.direction === 'down' ? 'thấp hơn' : 'cao hơn';
      return `- Trường hợp ${i + 1}: ${label} = ${a.topDeviation.value}, ${directionLabel} trung bình đội nhóm (${a.topDeviation.teamAverage})`;
    })
    .join('\n');

  return `

BỔ SUNG - hệ thống phát hiện bất thường (mô hình Isolation Forest) vừa quét riêng và tìm thấy ${anomalies.length} trường hợp nhân viên có chỉ số lệch hẳn so với mặt bằng chung đội nhóm (KHÔNG gắn với danh tính cụ thể nào - chỉ dùng làm bối cảnh bổ sung, không phải số liệu của các phạm vi ở trên):
${lines}

Với MỖI mục bạn đã chọn ở trên, nếu xét thấy có liên hệ hợp lý với các trường hợp bất thường này (hoặc với chính số liệu của mục đó), hãy bổ sung thêm trường "actionPlan" - một object gồm:
- "action": MỘT hành động cụ thể nên làm, 1 câu tiếng Việt
- "priority": "high" (cần làm ngay) | "medium" | "low"
- "reason": vì sao hành động này quan trọng, dựa trên số liệu/bối cảnh đã cho, không bịa thêm số liệu mới
- "expectedEffect": tác động kỳ vọng nếu thực hiện, 1 câu ngắn
- "effort": mức công sức ước tính bằng tiếng Việt, ví dụ "Thấp - 1 buổi họp" hoặc "Trung bình - cần theo dõi khoảng 2 tuần"

"actionPlan" là TUỲ CHỌN - bỏ qua hẳn trường này (không thêm "actionPlan": null) ở những mục không có gì cụ thể để đề xuất, KHÔNG bắt buộc phải có ở mọi mục.`;
}

function buildStructuredPrompt(range: string, candidates: Candidate[], anomalies: AnomalyInput[] = []): string {
  const rangeLabel = RANGE_LABELS[range] ?? range;
  const lines = candidates
    .map((c, index) => {
      const scopeLabel = c.scope === 'organization' ? 'toàn tổ chức' : c.scope === 'department' ? 'phòng ban' : 'dự án';
      return `[${index}] Phạm vi: ${scopeLabel} | Công việc tạo mới: ${c.totalTasksCreated} | Đã hoàn thành: ${c.totalTasksCompleted} | Tỷ lệ hoàn thành: ${c.completionRate}%`;
    })
    .join('\n');

  return `Bạn là hệ thống phân tích dữ liệu cho một nền tảng quản lý công việc dành cho doanh nghiệp vừa và nhỏ (SME). Dưới đây là các chỉ số ĐÃ TỔNG HỢP SẴN của nhiều phạm vi khác nhau (toàn tổ chức / từng phòng ban / từng dự án) trong khoảng "${rangeLabel}", mỗi phạm vi được đánh số [itemIndex].

NHIỆM VỤ: KHÔNG liệt kê hết - chỉ CHỌN RA 2 đến 4 mục ĐÁNG CHÚ Ý NHẤT (bất thường so với các mục còn lại, có rủi ro cần theo dõi, hoặc tích cực đáng ghi nhận).

Với MỖI mục được chọn, trả về một object JSON với các trường sau:
- "itemIndex": số nguyên, đúng bằng số [n] của mục trong danh sách dưới đây
- "severity": "critical" (cần hành động ngay) | "warning" (cần theo dõi) | "info" (điểm tích cực đáng ghi nhận)
- "metric": tên chỉ số ngắn gọn bằng tiếng Anh không dấu, ví dụ "completion_rate"
- "headline": MỘT câu tiếng Việt có dấu, dưới 20 từ. QUAN TRỌNG: bạn KHÔNG biết tên thật của phòng ban/dự án (chỉ thấy số thứ tự ẩn danh) - TUYỆT ĐỐI không nêu tên riêng hay số thứ tự, chỉ mô tả hiện tượng, ví dụ "Tỷ lệ hoàn thành công việc thấp hơn đáng kể so với phần còn lại của tổ chức"
- "detail": 1-2 câu tiếng Việt giải thích thêm, CHỈ dựa trên số liệu đã cho, không bịa thêm số liệu nào khác
- "recommendation": một câu gợi ý hành động bằng tiếng Việt, hoặc null nếu mục này không cần hành động gì (vd điểm tích cực đơn thuần)
${anomalies.length > 0 ? '- "actionPlan": xem hướng dẫn riêng bên dưới (tuỳ chọn)' : ''}

Chỉ trả về DUY NHẤT một mảng JSON hợp lệ, KHÔNG kèm markdown code fence, KHÔNG kèm bất kỳ chữ giải thích nào khác. Ví dụ định dạng phản hồi:
[{"itemIndex":1,"severity":"warning","metric":"completion_rate","headline":"...","detail":"...","recommendation":"..."}]

Danh sách chỉ số:
${lines}${buildAnomalyContext(anomalies)}`;
}
