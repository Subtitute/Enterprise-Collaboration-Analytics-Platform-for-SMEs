import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { FormField, Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { QueryState } from '@/components/ui/QueryState';
import { Tabs } from '@/components/ui/Tabs';
import { CustomFilterSelect } from '@/components/ui/CustomFilterSelect';
import { PERMISSIONS } from '@/constants/permissions';
import { usePermissions } from '@/stores/auth.store';
import type { PipelineStage, SalesPipeline } from '@/types';
import { PageHeader, Section } from '@/features/payroll/shared';
import { pipelinesApi } from './api';
import { useDealForecastQuery, usePipelineAction, usePipelinesQuery } from './hooks';
import { formatDealValue, orderedStages, stageTone } from './utils';

/**
 * 10/12/2026: quy trinh ban hang - du bao doanh thu theo xac suat chot cua tung giai doan, va (voi PIPELINE_MANAGE)
 * cau hinh nhieu quy trinh: ten, bat/tat, mac dinh, giai doan (ten, xac suat, thu tu, them, xoa kem chuyen deal).
 */
export function SalesPipelinesPage() {
  const { t } = useTranslation();
  const canManage = usePermissions().includes(PERMISSIONS.PIPELINE_MANAGE);
  const query = usePipelinesQuery();
  const pipelines = query.data ?? [];
  const [tab, setTab] = useState('');
  const [creating, setCreating] = useState(false);
  const current = pipelines.find((pipeline) => pipeline.id === tab) ?? pipelines.find((pipeline) => pipeline.isDefault) ?? pipelines[0];

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('crm:pipelines.title')}
        subtitle={t('crm:pipelines.subtitle')}
        action={canManage && <Button onClick={() => setCreating(true)}>{t('crm:pipelines.create')}</Button>}
      />
      <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
        {current && (
          <>
            <Tabs
              tabs={pipelines.map((pipeline) => ({ value: pipeline.id, label: pipeline.isActive ? pipeline.name : `${pipeline.name} (${t('crm:pipelines.off')})` }))}
              value={current.id}
              onChange={setTab}
            />
            <ForecastSection pipelineId={current.id} />
            {canManage && <PipelineSettings key={current.id} pipeline={current} onDeleted={() => setTab('')} />}
          </>
        )}
      </QueryState>
      {creating && <CreatePipelineModal onClose={() => setCreating(false)} onCreated={(id) => setTab(id)} />}
    </div>
  );
}

function ForecastSection({ pipelineId }: { pipelineId: string }) {
  const { t } = useTranslation();
  const query = useDealForecastQuery(pipelineId);
  const data = query.data;
  return (
    <Section title={t('crm:pipelines.forecast')}>
      <p className="text-[13px] text-text-secondary">{t('crm:pipelines.forecastHint')}</p>
      <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
        {data && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {([
                ['openDeals', String(data.openDeals)],
                ['totalValue', formatDealValue(data.total)],
                ['weightedValue', formatDealValue(data.weighted)],
              ] as const).map(([key, value]) => (
                <div key={key} className="rounded-radius-sm bg-bg-subtle px-3 py-2">
                  <div className="text-[12px] text-text-secondary">{t(`crm:pipelines.${key}`)}</div>
                  <div className="font-mono text-[15px] font-semibold tabular-nums">{value}</div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <ForecastTable
                firstColumn={t('crm:pipelines.stage')}
                rows={data.byStage.map((row) => ({ key: row.stageId, label: `${row.name} · ${row.probability}%`, count: row.count, total: row.total, weighted: row.weighted }))}
              />
              <ForecastTable
                firstColumn={t('crm:pipelines.closeMonth')}
                rows={data.byMonth.map((row) => ({ key: row.month ?? 'none', label: row.month ?? t('crm:pipelines.noCloseDate'), count: row.count, total: row.total, weighted: row.weighted }))}
              />
            </div>
          </div>
        )}
      </QueryState>
    </Section>
  );
}

function ForecastTable({ firstColumn, rows }: { firstColumn: string; rows: Array<{ key: string; label: string; count: number; total: number; weighted: number }> }) {
  const { t } = useTranslation();
  if (rows.length === 0) return <p className="text-[13px] text-text-tertiary">{t('crm:pipelines.noOpenDeals')}</p>;
  return (
    <table className="w-full text-[13px]">
      <thead className="text-left text-text-secondary">
        <tr>
          <th className="px-2 py-1.5 font-medium">{firstColumn}</th>
          <th className="px-2 py-1.5 text-right font-medium">{t('crm:pipelines.deals')}</th>
          <th className="px-2 py-1.5 text-right font-medium">{t('crm:pipelines.totalValue')}</th>
          <th className="px-2 py-1.5 text-right font-medium">{t('crm:pipelines.weightedValue')}</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border-subtle">
        {rows.map((row) => (
          <tr key={row.key}>
            <td className="px-2 py-1.5">{row.label}</td>
            <td className="px-2 py-1.5 text-right font-mono tabular-nums">{row.count}</td>
            <td className="px-2 py-1.5 text-right font-mono tabular-nums">{formatDealValue(row.total)}</td>
            <td className="px-2 py-1.5 text-right font-mono tabular-nums">{formatDealValue(row.weighted)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function PipelineSettings({ pipeline, onDeleted }: { pipeline: SalesPipeline; onDeleted: () => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState(pipeline.name);
  const [newStage, setNewStage] = useState({ name: '', probability: '50' });
  const stages = orderedStages(pipeline.stages);
  const openStages = stages.filter((stage) => stage.kind === 'OPEN');
  const rename = usePipelineAction(() => pipelinesApi.update(pipeline.id, { name: name.trim() }), 'crm:pipelines.saved');
  const toggle = usePipelineAction(() => pipelinesApi.update(pipeline.id, { isActive: !pipeline.isActive }), 'crm:pipelines.saved');
  const makeDefault = usePipelineAction(() => pipelinesApi.update(pipeline.id, { isDefault: true }), 'crm:pipelines.saved');
  const remove = usePipelineAction(() => pipelinesApi.remove(pipeline.id), 'crm:pipelines.deleted');
  const addStage = usePipelineAction(() => pipelinesApi.addStage(pipeline.id, { name: newStage.name.trim(), probability: Number(newStage.probability) }), 'crm:pipelines.saved');
  const reorder = usePipelineAction((ids: string[]) => pipelinesApi.reorder(pipeline.id, ids), 'crm:pipelines.saved');

  function move(index: number, offset: number) {
    const ids = openStages.map((stage) => stage.id);
    const target = index + offset;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    reorder.mutate(ids);
  }

  return (
    <Section title={t('crm:pipelines.settings')}>
      <div className="flex flex-wrap items-end gap-2">
        <div className="w-72">
          <FormField label={t('crm:pipelines.name')} htmlFor="pipeline-name">
            <Input id="pipeline-name" value={name} onChange={(e) => setName(e.target.value)} />
          </FormField>
        </div>
        <Button variant="outline" size="sm" disabled={!name.trim() || name.trim() === pipeline.name} isLoading={rename.isPending} onClick={() => rename.mutate(undefined)}>
          {t('crm:pipelines.save')}
        </Button>
        {!pipeline.isDefault && (
          <>
            <Button variant="outline" size="sm" isLoading={toggle.isPending} onClick={() => toggle.mutate(undefined)}>
              {pipeline.isActive ? t('crm:pipelines.turnOff') : t('crm:pipelines.turnOn')}
            </Button>
            {pipeline.isActive && (
              <Button variant="outline" size="sm" isLoading={makeDefault.isPending} onClick={() => makeDefault.mutate(undefined)}>
                {t('crm:pipelines.makeDefault')}
              </Button>
            )}
            <Button variant="outline" size="sm" isLoading={remove.isPending} onClick={() => window.confirm(t('crm:pipelines.confirmDelete')) && remove.mutate(undefined, { onSuccess: onDeleted })}>
              {t('crm:pipelines.delete')}
            </Button>
          </>
        )}
        {pipeline.isDefault && <span className="text-[12px] text-text-tertiary">{t('crm:pipelines.defaultHint')}</span>}
      </div>

      <table className="w-full text-[13px]">
        <thead className="text-left text-text-secondary">
          <tr>
            <th className="px-2 py-1.5 font-medium">{t('crm:pipelines.stage')}</th>
            <th className="px-2 py-1.5 font-medium">{t('crm:pipelines.probability')}</th>
            <th className="px-2 py-1.5 text-right font-medium">{t('crm:pipelines.deals')}</th>
            <th className="px-2 py-1.5" />
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {stages.map((stage) => (
            <StageRow
              key={`${stage.id}-${stage.name}-${stage.probability}`}
              stage={stage}
              others={openStages.filter((other) => other.id !== stage.id)}
              index={openStages.findIndex((open) => open.id === stage.id)}
              openCount={openStages.length}
              onMove={move}
            />
          ))}
        </tbody>
      </table>

      <div className="flex flex-wrap items-end gap-2">
        <div className="w-60">
          <FormField label={t('crm:pipelines.newStage')} htmlFor="new-stage-name">
            <Input id="new-stage-name" value={newStage.name} onChange={(e) => setNewStage({ ...newStage, name: e.target.value })} />
          </FormField>
        </div>
        <div className="w-28">
          <FormField label={t('crm:pipelines.probability')} htmlFor="new-stage-prob">
            <Input id="new-stage-prob" type="number" min={0} max={100} value={newStage.probability} onChange={(e) => setNewStage({ ...newStage, probability: e.target.value })} />
          </FormField>
        </div>
        <Button size="sm" disabled={!newStage.name.trim()} isLoading={addStage.isPending} onClick={() => addStage.mutate(undefined, { onSuccess: () => setNewStage({ name: '', probability: '50' }) })}>
          {t('crm:pipelines.addStage')}
        </Button>
      </div>
    </Section>
  );
}

function StageRow({ stage, others, index, openCount, onMove }: { stage: PipelineStage; others: PipelineStage[]; index: number; openCount: number; onMove: (index: number, offset: number) => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState(stage.name);
  const [probability, setProbability] = useState(String(stage.probability));
  const [moveTo, setMoveTo] = useState('');
  const [deleting, setDeleting] = useState(false);
  const isOpen = stage.kind === 'OPEN';
  const changed = name.trim() !== stage.name || Number(probability) !== stage.probability;
  const save = usePipelineAction(() => pipelinesApi.updateStage(stage.id, { name: name.trim(), ...(isOpen ? { probability: Number(probability) } : {}) }), 'crm:pipelines.saved');
  const remove = usePipelineAction(() => pipelinesApi.removeStage(stage.id, moveTo || undefined), 'crm:pipelines.deleted');

  return (
    <tr>
      <td className="px-2 py-1.5">
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 shrink-0 rounded-full ${stageTone(stage).dot}`} />
          <div className="w-56">
            <Input value={name} onChange={(e) => setName(e.target.value)} aria-label={t('crm:pipelines.stage')} />
          </div>
          {!isOpen && <span className="text-[12px] text-text-tertiary">{t(`crm:pipelines.kind.${stage.kind}`)}</span>}
        </div>
      </td>
      <td className="px-2 py-1.5">
        <div className="w-24">
          <Input type="number" min={0} max={100} value={probability} disabled={!isOpen} onChange={(e) => setProbability(e.target.value)} aria-label={t('crm:pipelines.probability')} />
        </div>
      </td>
      <td className="px-2 py-1.5 text-right font-mono tabular-nums">{stage.dealCount ?? 0}</td>
      <td className="px-2 py-1.5">
        <div className="flex flex-wrap justify-end gap-1">
          {isOpen && (
            <>
              <Button variant="ghost" size="sm" disabled={index <= 0} onClick={() => onMove(index, -1)} aria-label={t('crm:pipelines.moveUp')}>↑</Button>
              <Button variant="ghost" size="sm" disabled={index >= openCount - 1} onClick={() => onMove(index, 1)} aria-label={t('crm:pipelines.moveDown')}>↓</Button>
            </>
          )}
          <Button variant="outline" size="sm" disabled={!changed || !name.trim()} isLoading={save.isPending} onClick={() => save.mutate(undefined)}>
            {t('crm:pipelines.save')}
          </Button>
          {isOpen && openCount > 1 && (
            <Button variant="outline" size="sm" onClick={() => ((stage.dealCount ?? 0) > 0 ? setDeleting(true) : window.confirm(t('crm:pipelines.confirmDeleteStage')) && remove.mutate(undefined))}>
              {t('crm:pipelines.delete')}
            </Button>
          )}
        </div>
        {deleting && (
          <Modal
            open
            onClose={() => setDeleting(false)}
            title={t('crm:pipelines.moveDealsTitle', { name: stage.name })}
            footer={
              <Button disabled={!moveTo} isLoading={remove.isPending} onClick={() => remove.mutate(undefined, { onSuccess: () => setDeleting(false) })}>
                {t('crm:pipelines.moveAndDelete')}
              </Button>
            }
          >
            <p className="mb-3 text-[13px] text-text-secondary">{t('crm:pipelines.moveDealsHint', { count: stage.dealCount ?? 0 })}</p>
            <CustomFilterSelect
              value={moveTo}
              options={[{ value: '', label: t('crm:pipelines.chooseStage') }, ...others.map((other) => ({ value: other.id, label: other.name }))]}
              onChange={setMoveTo}
              ariaLabel={t('crm:pipelines.chooseStage')}
              position="bottom"
            />
          </Modal>
        )}
      </td>
    </tr>
  );
}

function CreatePipelineModal({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [stages, setStages] = useState([
    { name: '', probability: '20' },
    { name: '', probability: '50' },
  ]);
  const valid = name.trim() && stages.length > 0 && stages.every((stage) => stage.name.trim());
  const create = usePipelineAction(
    () => pipelinesApi.create({ name: name.trim(), stages: stages.map((stage) => ({ name: stage.name.trim(), probability: Number(stage.probability) })) }),
    'crm:pipelines.created',
  );

  return (
    <Modal
      open
      onClose={onClose}
      preventCloseWhilePending={create.isPending}
      title={t('crm:pipelines.create')}
      footer={
        <Button disabled={!valid} isLoading={create.isPending} onClick={() => create.mutate(undefined, { onSuccess: (created) => { onCreated((created as SalesPipeline).id); onClose(); } })}>
          {t('crm:pipelines.save')}
        </Button>
      }
    >
      <div className="space-y-3">
        <FormField label={t('crm:pipelines.name')} htmlFor="create-pipeline-name" required>
          <Input id="create-pipeline-name" value={name} onChange={(e) => setName(e.target.value)} />
        </FormField>
        <p className="text-[12px] text-text-secondary">{t('crm:pipelines.createHint')}</p>
        {stages.map((stage, index) => (
          <div key={index} className="flex items-end gap-2">
            <div className="flex-1">
              <Input value={stage.name} placeholder={t('crm:pipelines.stage')} aria-label={t('crm:pipelines.stage')} onChange={(e) => setStages(stages.map((item, i) => (i === index ? { ...item, name: e.target.value } : item)))} />
            </div>
            <div className="w-24">
              <Input type="number" min={0} max={100} value={stage.probability} aria-label={t('crm:pipelines.probability')} onChange={(e) => setStages(stages.map((item, i) => (i === index ? { ...item, probability: e.target.value } : item)))} />
            </div>
            <Button variant="ghost" size="sm" disabled={stages.length === 1} onClick={() => setStages(stages.filter((_, i) => i !== index))}>
              {t('crm:pipelines.delete')}
            </Button>
          </div>
        ))}
        <Button variant="outline" size="sm" onClick={() => setStages([...stages, { name: '', probability: '50' }])}>
          {t('crm:pipelines.addStage')}
        </Button>
      </div>
    </Modal>
  );
}
