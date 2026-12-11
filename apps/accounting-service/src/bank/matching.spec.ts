import { autoMatches, candidatesFor } from './matching';

// 10/12/2026: doi soat sao ke ngan hang.
describe('matching', () => {
  const movements = [
    { voucherId: 'v1', number: 'BC2026-0001', date: '2026-12-01', description: 'KH A tra tien', net: 11_000_000 },
    { voucherId: 'v2', number: 'BN2026-0001', date: '2026-12-02', description: 'Tra NCC', net: -5_000_000 },
    { voucherId: 'v3', number: 'BN2026-0002', date: '2026-12-03', description: 'Tra NCC', net: -5_000_000 },
    { voucherId: 'v4', number: 'BC2026-0002', date: '2026-11-01', description: 'Cu', net: 11_000_000 },
  ];

  it('ung vien: dung chieu, dung so tien, trong 5 ngay, chua bi khop', () => {
    expect(candidatesFor({ id: 'l1', date: '2026-12-02', amount: 11_000_000 }, movements, new Set()).map((m) => m.voucherId)).toEqual(['v1']);
    expect(candidatesFor({ id: 'l1', date: '2026-12-02', amount: -11_000_000 }, movements, new Set())).toEqual([]);
    expect(candidatesFor({ id: 'l1', date: '2026-12-02', amount: 11_000_000 }, movements, new Set(['v1']))).toEqual([]);
  });

  it('tu dong khop chi khi 1-1; 2 chung tu cung so tien thi de nguoi dung chon', () => {
    const lines = [
      { id: 'l1', date: '2026-12-01', amount: 11_000_000 },
      { id: 'l2', date: '2026-12-02', amount: -5_000_000 },
    ];
    expect(autoMatches(lines, movements, new Set())).toEqual([{ lineId: 'l1', voucherId: 'v1' }]);
  });
});
