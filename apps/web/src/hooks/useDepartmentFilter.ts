import { useMemo } from 'react';
import { useDepartmentsQuery } from '@/features/admin/hooks';
import { useAuthStore, useDataScope } from '@/stores/auth.store';

/**
 * 08/12/2026: bo loc phong ban cho Dashboard/Phan tich theo pham vi du lieu cua vai tro (thay cho kiem tra
 * USER_MANAGE truoc day):
 *  - toan doanh nghiep: "Tat ca phong ban" + moi phong ban;
 *  - pham vi phong ban: cac phong trong pham vi (phong minh, phong minh quan ly, phong con), mac dinh phong minh;
 *  - ca nhan: khong co bo loc (backend tu gioi han).
 * `resolve(selected)` tra ve phong ban gui len API ('' = toan doanh nghiep).
 */
export function useDepartmentFilter(allLabel: string) {
  const { dataScope, departmentIds } = useDataScope();
  const ownDepartmentId = useAuthStore((s) => s.user?.departmentId) ?? '';
  const departmentsQuery = useDepartmentsQuery();
  const isOrgScope = dataScope === 'organization';

  const options = useMemo(() => {
    const all = departmentsQuery.data ?? [];
    if (isOrgScope) return [{ value: '', label: allLabel }, ...all.map((d) => ({ value: d.id, label: d.name }))];
    const inScope = departmentIds.length ? departmentIds : ownDepartmentId ? [ownDepartmentId] : [];
    return all.filter((d) => inScope.includes(d.id)).map((d) => ({ value: d.id, label: d.name }));
  }, [departmentsQuery.data, isOrgScope, departmentIds, ownDepartmentId, allLabel]);

  const fallback = isOrgScope ? '' : ownDepartmentId || options[0]?.value || '';
  return {
    isOrgScope,
    dataScope,
    options,
    showFilter: isOrgScope || options.length > 1,
    departments: departmentsQuery.data ?? [],
    resolve: (selected: string) => (selected && options.some((o) => o.value === selected) ? selected : fallback),
  };
}
