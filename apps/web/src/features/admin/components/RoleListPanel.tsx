import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Modal';
import { EditIcon, LockIcon, PlusIcon, TrashIcon } from '@/components/ui/Icons';
import { cn } from '@/lib/utils';
import type { DataScope, RoleWithPermissions } from '@/types';
import { useDeleteRole } from '../hooks';
import { formatRoleName } from '../roles-permissions.constants';
import { RoleModal } from './RoleModal';

const SCOPE_BADGE: Record<DataScope, string> = {
  organization: 'bg-accent-soft text-accent border-accent/20',
  department: 'bg-info-soft text-info border-info/20',
  self: 'bg-bg-subtle text-text-secondary border-border-subtle',
};

/**
 * 08/12/2026: danh sach vai tro cua doanh nghiep - ten, pham vi du lieu, so nguoi dang giu. Vai tro he
 * thong (Quan tri vien, Giam doc, Truong phong, Nhan vien) chi chinh quyen o ma tran ben duoi; vai tro tu
 * tao doi ten/pham vi duoc va xoa duoc khi khong con ai giu (backend kiem tra lai: ROLE_IN_USE).
 */
export function RoleListPanel({ roles }: { roles: RoleWithPermissions[] }) {
  const { t } = useTranslation();
  const deleteRole = useDeleteRole();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editing, setEditing] = useState<RoleWithPermissions | null>(null);
  const [deleting, setDeleting] = useState<RoleWithPermissions | null>(null);

  return (
    <section className="rounded-radius-md border border-border-subtle bg-white">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-text-primary">{t('admin:roleList.title')}</h2>
          <p className="text-xs text-text-tertiary">{t('admin:roleList.subtitle')}</p>
        </div>
        <Button size="sm" onClick={() => setIsCreateOpen(true)}>
          <PlusIcon className="h-3.5 w-3.5" />
          {t('admin:roleList.create')}
        </Button>
      </header>

      <ul className="divide-y divide-border-subtle">
        {roles.map((role) => {
          const isSystem = Boolean(role.systemKey);
          const scope = role.dataScope ?? 'self';
          const inUse = (role.userCount ?? 0) > 0;
          return (
            <li key={role.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-[13px] font-semibold text-text-primary">{formatRoleName(role.name, t)}</span>
                  {isSystem && (
                    <span className="inline-flex items-center gap-1 rounded-[3px] bg-bg-subtle px-1.5 py-0.5 text-[10px] font-medium text-text-tertiary">
                      <LockIcon className="h-2.5 w-2.5" />
                      {t('admin:roleList.systemBadge')}
                    </span>
                  )}
                </div>
                {role.description && <p className="truncate text-xs text-text-tertiary">{role.description}</p>}
              </div>
              <span className={cn('rounded-full border px-2 py-0.5 text-[11px] font-medium', SCOPE_BADGE[scope])}>
                {t(`admin:dataScope.${scope}`)}
              </span>
              <span className="w-24 text-right text-xs text-text-secondary">{t('admin:roleList.userCount', { count: role.userCount ?? 0 })}</span>
              <div className="flex w-16 justify-end gap-1">
                {!isSystem && (
                  <>
                    <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={t('admin:roleList.edit')} onClick={() => setEditing(role)}>
                      <EditIcon className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      disabled={inUse}
                      title={inUse ? t('admin:roleList.deleteBlocked') : undefined}
                      aria-label={t('admin:roleList.delete')}
                      onClick={() => setDeleting(role)}
                    >
                      <TrashIcon className="h-3.5 w-3.5" />
                    </Button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <RoleModal open={isCreateOpen} onClose={() => setIsCreateOpen(false)} roles={roles} />
      <RoleModal open={Boolean(editing)} onClose={() => setEditing(null)} role={editing} roles={roles} />
      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) deleteRole.mutate(deleting.id);
          setDeleting(null);
        }}
        title={t('admin:roleList.deleteTitle')}
        description={deleting ? t('admin:roleList.deleteDescription', { name: deleting.name }) : undefined}
        confirmLabel={t('admin:roleList.delete')}
        danger
      />
    </section>
  );
}
