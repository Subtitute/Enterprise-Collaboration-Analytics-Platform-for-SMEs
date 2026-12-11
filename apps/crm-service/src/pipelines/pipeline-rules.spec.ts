import { DealStage } from '@app/common-dto';
import { DEFAULT_STAGES, canMoveDeal, legacyStageOf, newPipelineStages, weightedValue } from './pipeline-rules';

// 10/12/2026: quy tac thuan cua quy trinh ban hang.
describe('pipeline-rules', () => {
  it('quy trinh mac dinh giu 6 giai doan cu, dung 1 Thang va 1 Thua', () => {
    expect(DEFAULT_STAGES.map((stage) => stage.legacyStage)).toEqual([DealStage.NEW, DealStage.CONTACTED, DealStage.PROPOSAL, DealStage.NEGOTIATION, DealStage.WON, DealStage.LOST]);
    expect(DEFAULT_STAGES.filter((stage) => stage.kind === 'WON')).toHaveLength(1);
    expect(DEFAULT_STAGES.filter((stage) => stage.kind === 'LOST')).toHaveLength(1);
  });

  it('quy trinh moi: giai doan dang theo do nguoi dung dat + Thang/Thua o cuoi', () => {
    const stages = newPipelineStages([{ name: ' Khảo sát ', probability: 20 }]);
    expect(stages).toEqual([
      { name: 'Khảo sát', kind: 'OPEN', probability: 20, legacyStage: null },
      { name: 'Thắng', kind: 'WON', probability: 100, legacyStage: null },
      { name: 'Thua', kind: 'LOST', probability: 0, legacyStage: null },
    ]);
  });

  it('gia tri cu: chot theo ket qua, dang theo theo giai doan goc hoac NEW', () => {
    expect(legacyStageOf({ kind: 'WON', legacyStage: null })).toBe(DealStage.WON);
    expect(legacyStageOf({ kind: 'LOST', legacyStage: null })).toBe(DealStage.LOST);
    expect(legacyStageOf({ kind: 'OPEN', legacyStage: DealStage.PROPOSAL })).toBe(DealStage.PROPOSAL);
    expect(legacyStageOf({ kind: 'OPEN', legacyStage: null })).toBe(DealStage.NEW);
  });

  it('chuyen giai doan: chi tu giai doan dang theo, cung quy trinh, khac giai doan', () => {
    const open = { id: 'a', pipelineId: 'p', kind: 'OPEN' as const };
    expect(canMoveDeal(open, { id: 'b', pipelineId: 'p' })).toBe(true);
    expect(canMoveDeal(open, { id: 'a', pipelineId: 'p' })).toBe(false);
    expect(canMoveDeal(open, { id: 'c', pipelineId: 'q' })).toBe(false);
    expect(canMoveDeal({ ...open, kind: 'WON' }, { id: 'b', pipelineId: 'p' })).toBe(false);
  });

  it('du bao: tong gia tri va gia tri theo xac suat', () => {
    expect(weightedValue([{ value: 100, probability: 75 }, { value: 40, probability: 10 }])).toEqual({ total: 140, weighted: 79 });
  });
});
