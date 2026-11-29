// 29/11/2026: lam moi continuous aggregate luc khoi dong - lap cho hut khi stack tat > 3 ngay hoac su kien ghi lui ngay.
import { CONTINUOUS_AGGREGATES, refreshContinuousAggregates } from './schema-bootstrap';

describe('refreshContinuousAggregates', () => {
  it('lam moi du 4 aggregate, toan bo lich su toi 1 gio truoc', async () => {
    const query = jest.fn().mockResolvedValue(undefined);
    await refreshContinuousAggregates({ query } as never);

    expect(query).toHaveBeenCalledTimes(CONTINUOUS_AGGREGATES.length);
    expect(query.mock.calls.map((call) => call[1][0])).toEqual([...CONTINUOUS_AGGREGATES]);
    for (const [sql] of query.mock.calls) {
      expect(sql).toContain('CALL refresh_continuous_aggregate($1, NULL,');
      expect(sql).toContain("INTERVAL '1 hour'");
    }
  });

  it('1 aggregate loi -> van lam moi cac aggregate con lai, khong nem loi (khong chan khoi dong)', async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('relation "weekly_project_progress" does not exist'))
      .mockResolvedValue(undefined);

    await expect(refreshContinuousAggregates({ query } as never)).resolves.toBeUndefined();
    expect(query).toHaveBeenCalledTimes(CONTINUOUS_AGGREGATES.length);
  });
});
