/**
 * 08/12/2026: cay phong ban (Khoi -> Phong -> To) - ham thuan, khong phu thuoc DB, dung chung cho
 * DepartmentsService (chan vong lap) va AuthService (tinh departmentIds ky vao JWT).
 */
export interface DepartmentNode {
  id: string;
  parentId?: string | null;
  managerId?: string | null;
}

/** Cac phong goc + moi phong con chau cua chung (khong trung, giu thu tu goc truoc). */
export function collectSubtree(nodes: readonly DepartmentNode[], rootIds: readonly string[]): string[] {
  const children = new Map<string, string[]>();
  for (const n of nodes) {
    if (!n.parentId) continue;
    children.set(n.parentId, [...(children.get(n.parentId) ?? []), n.id]);
  }
  const result: string[] = [];
  const seen = new Set<string>();
  const queue = rootIds.filter(Boolean);
  while (queue.length) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    result.push(id);
    queue.push(...(children.get(id) ?? []));
  }
  return result;
}

/** Dat `newParentId` lam phong cha cua `id` co tao vong khong (cha la chinh no hoac la con chau cua no). */
export function wouldCreateCycle(nodes: readonly DepartmentNode[], id: string, newParentId: string | null): boolean {
  if (!newParentId) return false;
  const parentOf = new Map(nodes.map((n) => [n.id, n.parentId ?? null]));
  const visited = new Set<string>();
  let current: string | null = newParentId;
  while (current) {
    if (current === id) return true;
    if (visited.has(current)) return true;
    visited.add(current);
    current = parentOf.get(current) ?? null;
  }
  return false;
}

/**
 * Phong ban trong pham vi cua 1 nguoi: phong minh thuoc + phong minh phu trach (managerId) + moi phong
 * con cua cac phong do. Rong neu nguoi do khong thuoc va khong phu trach phong nao.
 */
export function scopeDepartmentIdsFor(
  nodes: readonly DepartmentNode[],
  userId: string,
  departmentId: string | null | undefined,
): string[] {
  const managed = nodes.filter((n) => n.managerId === userId).map((n) => n.id);
  return collectSubtree(nodes, [departmentId ?? '', ...managed].filter(Boolean));
}
