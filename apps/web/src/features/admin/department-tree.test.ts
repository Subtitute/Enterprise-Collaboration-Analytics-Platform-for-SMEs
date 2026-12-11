// 08/12/2026: cay phong ban phia giao dien (thut le + loai con chau khoi danh sach phong ban cha).
import { departmentSubtreeIds, flattenDepartmentTree } from './department-tree';

const dept = (id: string, name: string, parentId: string | null = null) => ({ id, name, parentId });

describe('department-tree', () => {
  const list = [dept('k', 'Khối Kinh doanh'), dept('p2', 'Phòng Bán lẻ', 'k'), dept('p1', 'Phòng Bán buôn', 'k'), dept('t', 'Tổ 1', 'p1'), dept('x', 'Kế toán')];

  it('duyet theo chieu sau, sap xep theo ten trong cung cap, kem do sau', () => {
    expect(flattenDepartmentTree(list).map((n) => `${n.depth}:${n.department.id}`)).toEqual(['0:x', '0:k', '1:p1', '2:t', '1:p2']);
  });

  it('cha khong ton tai -> cap cao nhat; tap con chau gom chinh no', () => {
    expect(flattenDepartmentTree([dept('a', 'A', 'mat-tich')])[0].depth).toBe(0);
    expect([...departmentSubtreeIds(list, 'k')].sort()).toEqual(['k', 'p1', 'p2', 't']);
  });
});
