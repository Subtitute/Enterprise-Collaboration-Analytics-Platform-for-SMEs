import React from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { CustomFilterSelect } from '@/components/ui/CustomFilterSelect';
import { QueryState } from '@/components/ui/QueryState';
import { FullPageSpinner } from '@/components/ui/Spinner';
import { EmptyState } from '@/components/ui/EmptyState';
import { UsersIcon, EditIcon, ClockIcon } from '@/components/ui/Icons';
import type { Attendance, AttendanceAdjustment, OvertimeRequest, User, Department } from '@/types';
import { MonthlyTimesheetTable } from './MonthlyTimesheetTable';
import { ExceptionsPanel } from './ExceptionsPanel';
import { PendingAdjustmentsList } from './PendingAdjustmentsList';
import { PendingOvertimeList } from './PendingOvertimeList';
import { OrgAttendanceLogTable } from './OrgAttendanceLogTable';
import { RosterPanel } from './RosterPanel';
import { usePermissions } from '@/stores/auth.store';
import { PERMISSIONS } from '@/constants/permissions';
import type { ViewingPhotoTarget } from './attendance-shared';

export interface OrgAttendanceCardProps {
  canViewAll: boolean;
  canViewAdjustments: boolean;
  canViewOvertime: boolean;
  // 04/11/2026: them tab 'exceptions' (Ngoai le). 11/12/2026: them tab 'roster' (Xep ca).
  orgSubTab: 'timesheet' | 'log' | 'exceptions' | 'roster' | 'adjustments' | 'overtime';
  setOrgSubTab: (tab: 'timesheet' | 'log' | 'exceptions' | 'roster' | 'adjustments' | 'overtime') => void;
  pendingAdjustmentsCount: number;
  pendingOtCount: number;
  orgSelectedMonth: string;
  setOrgSelectedMonth: (m: string) => void;
  monthOptions: { value: string; label: string }[];
  pendingAdjustmentsWithName: (AttendanceAdjustment & { userName: string })[];
  pendingOvertimeWithName: (OvertimeRequest & { userName: string })[];
  onApproveAdjustment: (id: string) => void;
  onRejectAdjustment: (id: string) => void;
  onApproveOt: (id: string) => void;
  onRejectOt: (id: string) => void;
  isAllAttendanceLoading: boolean;
  isAllAttendanceError: boolean;
  isDepartmentsLoading: boolean;
  onRetryAllAttendance: () => void;
  filteredAllRecords: Attendance[];
  orgUsers: User[];
  departments: Department[];
  today: string;
  // 04/11/2026: bo approvedOvertime/approvedLeaveRequests/calendarEvents - bang cong lay du lieu da tinh tu may chu.
  userNameMap: Record<string, string>;
  approvedAdjustmentAttendanceIds: Set<string>;
  onNavigateUser: (userId: string) => void;
  onViewPhoto: (target: ViewingPhotoTarget) => void;
}

export function OrgAttendanceCard({
  canViewAll,
  canViewAdjustments,
  canViewOvertime,
  orgSubTab,
  setOrgSubTab,
  pendingAdjustmentsCount,
  pendingOtCount,
  orgSelectedMonth,
  setOrgSelectedMonth,
  monthOptions,
  pendingAdjustmentsWithName,
  pendingOvertimeWithName,
  onApproveAdjustment,
  onRejectAdjustment,
  onApproveOt,
  onRejectOt,
  isAllAttendanceLoading,
  isAllAttendanceError,
  isDepartmentsLoading,
  onRetryAllAttendance,
  filteredAllRecords,
  orgUsers,
  departments,
  today,
  userNameMap,
  approvedAdjustmentAttendanceIds,
  onNavigateUser,
  onViewPhoto,
}: OrgAttendanceCardProps) {
  const { t } = useTranslation();
  const permissions = usePermissions();

  return (
    <Card className="border border-border-subtle bg-surface shadow-none overflow-hidden rounded-radius-md">
      <CardHeader className="pb-3 border-b border-border-subtle">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          {/* Tiêu đề & Segmented Control */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <UsersIcon className="h-4 w-4 text-text-tertiary" />
              <CardTitle className="text-[15px] font-semibold text-text-primary">
                {t('hrm:extensions.orgTabs.mainTitle')}
              </CardTitle>
            </div>

            {/* Sub-tabs điều hướng: Segmented Control phẳng (nền bg-subtle, active nền trắng + Ink w600 + border subtle) */}
            <div className="flex flex-wrap items-center gap-1 rounded-radius-sm bg-bg-subtle p-1 border border-border-subtle">
              {canViewAll && (
                <button
                  type="button"
                  onClick={() => setOrgSubTab('timesheet')}
                  className={`px-3 py-1 text-[13px] leading-5 rounded-[4px] transition-all cursor-pointer ${
                    orgSubTab === 'timesheet'
                      ? 'bg-white text-text-primary font-semibold shadow-xs border border-border-subtle'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {t('hrm:extensions.orgTabs.subtabs.timesheet')}
                </button>
              )}

              {canViewAll && (
                <button
                  type="button"
                  onClick={() => setOrgSubTab('log')}
                  className={`px-3 py-1 text-[13px] leading-5 rounded-[4px] transition-all cursor-pointer ${
                    orgSubTab === 'log'
                      ? 'bg-white text-text-primary font-semibold shadow-xs border border-border-subtle'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {t('hrm:extensions.orgTabs.subtabs.log')}
                </button>
              )}

              {canViewAll && (
                <button
                  type="button"
                  onClick={() => setOrgSubTab('exceptions')}
                  className={`px-3 py-1 text-[13px] leading-5 rounded-[4px] transition-all cursor-pointer ${
                    orgSubTab === 'exceptions'
                      ? 'bg-white text-text-primary font-semibold shadow-xs border border-border-subtle'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {t('hrm:extensions.orgTabs.subtabs.exceptions')}
                </button>
              )}

              {/* 11/12/2026: bang xep ca theo tuan. */}
              {canViewAll && (
                <button
                  type="button"
                  onClick={() => setOrgSubTab('roster')}
                  className={`px-3 py-1 text-[13px] leading-5 rounded-[4px] transition-all cursor-pointer ${
                    orgSubTab === 'roster'
                      ? 'bg-white text-text-primary font-semibold shadow-xs border border-border-subtle'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {t('hrm:extensions.orgTabs.subtabs.roster')}
                </button>
              )}

              {canViewAdjustments && (
                <button
                  type="button"
                  onClick={() => setOrgSubTab('adjustments')}
                  className={`flex items-center gap-1.5 px-3 py-1 text-[13px] leading-5 rounded-[4px] transition-all cursor-pointer ${
                    orgSubTab === 'adjustments'
                      ? 'bg-white text-text-primary font-semibold shadow-xs border border-border-subtle'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  <EditIcon className="h-3 w-3" />
                  <span>{t('hrm:extensions.orgTabs.subtabs.adjustments')}</span>
                  <span
                    className={`inline-flex items-center px-1.5 py-0.2 rounded-full text-[10px] font-mono font-medium ${
                      pendingAdjustmentsCount > 0
                        ? 'bg-warning-soft text-warning'
                        : 'bg-bg-muted text-text-tertiary'
                    }`}
                  >
                    {pendingAdjustmentsCount}
                  </span>
                </button>
              )}

              {canViewOvertime && (
                <button
                  type="button"
                  onClick={() => setOrgSubTab('overtime')}
                  className={`flex items-center gap-1.5 px-3 py-1 text-[13px] leading-5 rounded-[4px] transition-all cursor-pointer ${
                    orgSubTab === 'overtime'
                      ? 'bg-white text-text-primary font-semibold shadow-xs border border-border-subtle'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  <ClockIcon className="h-3 w-3" />
                  <span>{t('hrm:extensions.orgTabs.subtabs.overtime')}</span>
                  <span
                    className={`inline-flex items-center px-1.5 py-0.2 rounded-full text-[10px] font-mono font-medium ${
                      pendingOtCount > 0
                        ? 'bg-warning-soft text-warning'
                        : 'bg-bg-muted text-text-tertiary'
                    }`}
                  >
                    {pendingOtCount}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Bộ lọc tháng cho Quản lý tổ chức (khi xem Timesheet hoặc Log) */}
          {(orgSubTab === 'timesheet' || orgSubTab === 'log' || orgSubTab === 'exceptions') && (
            <div className="flex items-center gap-2">
              <CustomFilterSelect
                value={orgSelectedMonth}
                options={monthOptions}
                onChange={setOrgSelectedMonth}
                ariaLabel={t('hrm:attendancePage.monthFilter.ariaLabel')}
                className="min-w-[140px]"
              />
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent className="pt-4">
        {orgSubTab === 'adjustments' ? (
          <PendingAdjustmentsList
            adjustments={pendingAdjustmentsWithName}
            onApprove={onApproveAdjustment}
            onReject={onRejectAdjustment}
          />
        ) : orgSubTab === 'overtime' ? (
          <PendingOvertimeList
            overtimeList={pendingOvertimeWithName}
            onApprove={onApproveOt}
            onReject={onRejectOt}
          />
        ) : orgSubTab === 'timesheet' ? (
          // 04/11/2026: bang cong tu tai du lieu may chu (useTimesheetQuery) nen khong phu thuoc query nhat ky cham cong nua.
          <QueryState
            isLoading={isDepartmentsLoading}
            loadingFallback={<FullPageSpinner label={t('hrm:attendancePage.allAttendance.loading')} />}
          >
            <MonthlyTimesheetTable users={orgUsers} departments={departments} selectedMonth={orgSelectedMonth} today={today} />
          </QueryState>
        ) : orgSubTab === 'exceptions' ? (
          <ExceptionsPanel selectedMonth={orgSelectedMonth} today={today} users={orgUsers} />
        ) : orgSubTab === 'roster' ? (
          <RosterPanel
            users={orgUsers}
            departments={departments}
            today={today}
            canEdit={permissions.includes(PERMISSIONS.ATTENDANCE_ADJUSTMENT_APPROVE)}
            canManage={permissions.includes(PERMISSIONS.ORG_MANAGE)}
          />
        ) : (
          <QueryState
            isLoading={isAllAttendanceLoading || isDepartmentsLoading}
            isError={isAllAttendanceError}
            onRetry={onRetryAllAttendance}
            loadingFallback={<FullPageSpinner label={t('hrm:attendancePage.allAttendance.loading')} />}
            errorTitle={t('hrm:attendancePage.allAttendance.errorTitle')}
            errorDescription={t('hrm:attendancePage.allAttendance.errorDescription')}
          >
            {filteredAllRecords.length === 0 ? (
              <EmptyState
                title={t('hrm:attendancePage.allAttendance.emptyTitle')}
                description={
                  orgSelectedMonth !== 'all'
                    ? t('hrm:attendancePage.allAttendance.emptyFilteredDescription', {
                        month: monthOptions.find((m) => m.value === orgSelectedMonth)?.label,
                      })
                    : t('hrm:attendancePage.allAttendance.emptyDescription')
                }
              />
            ) : (
              <OrgAttendanceLogTable
                records={filteredAllRecords}
                userNameMap={userNameMap}
                today={today}
                approvedAdjustmentAttendanceIds={approvedAdjustmentAttendanceIds}
                onNavigateUser={onNavigateUser}
                onViewPhoto={onViewPhoto}
              />
            )}
          </QueryState>
        )}
      </CardContent>
    </Card>
  );
}

