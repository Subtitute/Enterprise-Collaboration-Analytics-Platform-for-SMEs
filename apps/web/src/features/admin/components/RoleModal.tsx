import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { FormField, Input, Radio, Textarea } from '@/components/ui/Input';
import { CustomFilterSelect } from '@/components/ui/CustomFilterSelect';
import { cn } from '@/lib/utils';
import type { DataScope, RoleWithPermissions } from '@/types';
import { useCreateRole, useUpdateRole } from '../hooks';
import { formatRoleName } from '../roles-permissions.constants';

// 08/12/2026: thu tu hien thi 3 muc pham vi du lieu (rong -> hep).
export const DATA_SCOPE_OPTIONS: DataScope[] = ['organization', 'department', 'self'];

/**
 * 08/12/2026: tao/sua vai tro tu tao cua doanh nghiep (vd Ke toan, Thu kho). Pham vi du lieu quyet dinh
 * nguoi giu vai tro thay du lieu cua ai; quyen (module) chinh tiep o ma tran ben duoi. Khi tao co the sao
 * chep bo quyen cua 1 vai tro co san de khong phai tick lai tu dau.
 */
export function RoleModal({
  open,
  onClose,
  role,
  roles,
}: {
  open: boolean;
  onClose: () => void;
  role?: RoleWithPermissions | null;
  roles: RoleWithPermissions[];
}) {
  const { t } = useTranslation();
  const createRole = useCreateRole();
  const updateRole = useUpdateRole();
  const isEditing = Boolean(role);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [dataScope, setDataScope] = useState<DataScope>('self');
  const [copyFromId, setCopyFromId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setName(role?.name ?? '');
    setDescription(role?.description ?? '');
    setDataScope(role?.dataScope ?? 'self');
    setCopyFromId('');
    setError('');
  }, [open, role]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t('admin:roleModal.nameRequired'));
      return;
    }
    const base = { name: trimmed, description: description.trim() || undefined, dataScope };
    if (isEditing && role) {
      updateRole.mutate({ id: role.id, payload: base }, { onSuccess: onClose });
      return;
    }
    const source = roles.find((r) => r.id === copyFromId);
    createRole.mutate({ ...base, permissionKeys: source?.permissionKeys ?? [] }, { onSuccess: onClose });
  }

  const isPending = createRole.isPending || updateRole.isPending;

  return (
    <Modal
      open={open}
      onClose={onClose}
      preventCloseWhilePending={isPending}
      title={isEditing ? t('admin:roleModal.editTitle') : t('admin:roleModal.createTitle')}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <FormField label={t('admin:roleModal.nameLabel')} htmlFor="role-name" error={error} required>
          <Input
            id="role-name"
            value={name}
            maxLength={50}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('admin:roleModal.namePlaceholder')}
          />
        </FormField>
        <FormField label={t('admin:roleModal.descriptionLabel')} htmlFor="role-description">
          <Textarea id="role-description" value={description} maxLength={255} onChange={(e) => setDescription(e.target.value)} />
        </FormField>

        <fieldset className="space-y-2">
          <legend className="mb-1 block text-xs font-semibold text-text-secondary">{t('admin:roleModal.scopeLabel')}</legend>
          {DATA_SCOPE_OPTIONS.map((scope) => (
            <label
              key={scope}
              className={cn(
                'flex cursor-pointer items-start gap-2.5 rounded-radius-md border p-3 transition-colors',
                dataScope === scope ? 'border-accent bg-accent-soft/30' : 'border-border-subtle hover:bg-bg-subtle',
              )}
            >
              <Radio name="role-scope" value={scope} checked={dataScope === scope} onChange={() => setDataScope(scope)} className="mt-0.5" />
              <span className="min-w-0">
                <span className="block text-[13px] font-semibold text-text-primary">{t(`admin:dataScope.${scope}`)}</span>
                <span className="block text-xs text-text-tertiary">{t(`admin:dataScope.${scope}Hint`)}</span>
              </span>
            </label>
          ))}
        </fieldset>

        {!isEditing && (
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-text-secondary">{t('admin:roleModal.copyFromLabel')}</label>
            <CustomFilterSelect
              value={copyFromId}
              onChange={setCopyFromId}
              ariaLabel={t('admin:roleModal.copyFromLabel')}
              options={[
                { value: '', label: t('admin:roleModal.copyFromNone') },
                ...roles.map((r) => ({ value: r.id, label: formatRoleName(r.name, t) })),
              ]}
            />
            <p className="text-xs text-text-tertiary">{t('admin:roleModal.copyFromHint')}</p>
          </div>
        )}

        <div className="mt-4 flex justify-end gap-2 border-t border-border-subtle pt-3">
          <Button type="button" variant="secondary" onClick={onClose} disabled={isPending}>
            {t('common:actions.cancel')}
          </Button>
          <Button type="submit" isLoading={isPending}>
            {isEditing ? t('admin:roleModal.save') : t('admin:roleModal.create')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
