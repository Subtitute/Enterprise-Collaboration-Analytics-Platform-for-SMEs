import { collectSubtree, scopeDepartmentIdsFor, wouldCreateCycle } from './department-tree';

/** 08/12/2026: cay phong ban - Khoi KD (kd) > Ban le (bl) > To 1 (t1); Ke toan (kt) doc lap. */
describe('department-tree', () => {
  const nodes = [
    { id: 'kd', parentId: null, managerId: 'u-truong-khoi' },
    { id: 'bl', parentId: 'kd', managerId: 'u-truong-bl' },
    { id: 't1', parentId: 'bl', managerId: null },
    { id: 'kt', parentId: null, managerId: 'u-ke-toan-truong' },
  ];

  it('collectSubtree gom phong goc va moi phong con chau, khong trung', () => {
    expect(collectSubtree(nodes, ['kd'])).toEqual(['kd', 'bl', 't1']);
    expect(collectSubtree(nodes, ['bl', 'kd'])).toEqual(['bl', 'kd', 't1']);
    expect(collectSubtree(nodes, [])).toEqual([]);
  });

  it('wouldCreateCycle chan dat phong cha la chinh no hoac con chau cua no', () => {
    expect(wouldCreateCycle(nodes, 'kd', 'kd')).toBe(true);
    expect(wouldCreateCycle(nodes, 'kd', 't1')).toBe(true);
    expect(wouldCreateCycle(nodes, 't1', 'kt')).toBe(false);
    expect(wouldCreateCycle(nodes, 'kt', null)).toBe(false);
  });

  it('scopeDepartmentIdsFor = phong minh thuoc + phong minh phu trach + phong con', () => {
    expect(scopeDepartmentIdsFor(nodes, 'u-truong-khoi', null)).toEqual(['kd', 'bl', 't1']);
    expect(scopeDepartmentIdsFor(nodes, 'u-nhan-vien', 't1')).toEqual(['t1']);
    expect(scopeDepartmentIdsFor(nodes, 'u-truong-bl', 'kt')).toEqual(['kt', 'bl', 't1']);
    expect(scopeDepartmentIdsFor(nodes, 'u-khac', null)).toEqual([]);
  });
});
