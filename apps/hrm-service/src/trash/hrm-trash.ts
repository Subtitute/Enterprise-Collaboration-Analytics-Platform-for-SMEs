import { Injectable, OnModuleInit } from '@nestjs/common';
import { TrashService, restoreRows } from '@app/common-guard';
import { CalendarEvent } from '../entities/calendar-event.entity';
import { PayrollParameter } from '../entities/payroll-parameter.entity';
import { PayrollRun } from '../entities/payroll-run.entity';
import { Payslip } from '../entities/payslip.entity';
import { SalaryComponent } from '../entities/salary-component.entity';
import { PayrollSettingsService } from '../payroll/payroll-settings.service';

/**
 * 10/12/2026: khoi phuc tu thung rac cua hrm (giu nguyen id): muc lich cong ty (khong gui lai thong bao ngay le), ky
 * luong nhap kem phieu luong, tham so phap ly va thanh phan luong (kiem tra lai toan bo cong thuc, sai thi khong khoi phuc).
 */
@Injectable()
export class HrmTrashHandlers implements OnModuleInit {
  constructor(
    private readonly trashService: TrashService,
    private readonly settings: PayrollSettingsService,
  ) {}

  onModuleInit(): void {
    this.trashService.register('calendar_event', {
      restore: async (manager, item) => restoreRows(manager, CalendarEvent, [(item.snapshot as unknown as { event: CalendarEvent }).event]),
    });
    this.trashService.register('payroll_run', {
      restore: async (manager, item) => {
        const snapshot = item.snapshot as unknown as { run: PayrollRun; payslips: Payslip[] };
        await restoreRows(manager, PayrollRun, [snapshot.run]);
        await restoreRows(manager, Payslip, snapshot.payslips);
      },
    });
    this.trashService.register('payroll_parameter', {
      restore: async (manager, item) => {
        await restoreRows(manager, PayrollParameter, [(item.snapshot as unknown as { parameter: PayrollParameter }).parameter]);
        await this.settings.assertFormulasValid(item.organizationId, manager);
      },
    });
    this.trashService.register('salary_component', {
      restore: async (manager, item) => {
        await restoreRows(manager, SalaryComponent, [(item.snapshot as unknown as { component: SalaryComponent }).component]);
        await this.settings.assertFormulasValid(item.organizationId, manager);
      },
    });
  }
}
