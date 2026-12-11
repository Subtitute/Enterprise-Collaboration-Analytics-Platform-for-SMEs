import type { Department } from '@/types';

/**
 * 08/12/2026: cay phong ban (Khoi -> Phong -> To) phia giao dien - duyet theo chieu sau de hien thi thut le,
 * va tap con chau de an khoi danh sach "Phong ban cha" (backend van chan vong lap: DEPARTMENT_PARENT_CYCLE).
 * Phong ban co parentId tro toi phong khong ton tai (du lieu le) duoc coi la cap cao nhat.
 */
export interface DepartmentNode {
  department: Department;
  depth: number;
}

export function flattenDepartmentTree(departments: Department[]): DepartmentNode[] {
  const ids = new Set(departments.map((d) => d.id));
  const children = new Map<string | null, Department[]>();
  for (const d of departments) {
    const parent = d.parentId && ids.has(d.parentId) ? d.parentId : null;
    children.set(parent, [...(children.get(parent) ?? []), d]);
  }
  const result: DepartmentNode[] = [];
  const visited = new Set<string>();
  const walk = (parent: string | null, depth: number) => {
    for (const d of (children.get(parent) ?? []).sort((a, b) => a.name.localeCompare(b.name, 'vi'))) {
      if (visited.has(d.id)) continue;
      visited.add(d.id);
      result.push({ department: d, depth });
      walk(d.id, depth + 1);
    }
  };
  walk(null, 0);
  // Du lieu vong lap (khong the xay ra neu di qua API) van hien thi o cap cao nhat thay vi bi an.
  for (const d of departments) if (!visited.has(d.id)) result.push({ department: d, depth: 0 });
  return result;
}

/** Phong ban `rootId` va moi phong con chau cua no. */
export function departmentSubtreeIds(departments: Department[], rootId: string): Set<string> {
  const result = new Set<string>([rootId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const d of departments) {
      if (d.parentId && result.has(d.parentId) && !result.has(d.id)) {
        result.add(d.id);
        grew = true;
      }
    }
  }
  return result;
}
