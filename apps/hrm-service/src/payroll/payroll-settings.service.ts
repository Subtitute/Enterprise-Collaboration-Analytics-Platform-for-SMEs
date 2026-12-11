// 10/12/2026: thung rac dung chung.
import { TrashService } from '@app/common-guard';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { ERROR_CODES } from '@app/common-dto';
import { toGmt7DateString } from '../attendance/attendance-date.util';
import { PayrollParameter } from '../entities/payroll-parameter.entity';
import { PayrollProfile } from '../entities/payroll-profile.entity';
import { SalaryComponent } from '../entities/salary-component.entity';
import {
  CreatePayrollParameterDto,
  CreateSalaryComponentDto,
  UpdatePayrollParameterDto,
  UpdateSalaryComponentDto,
  UpsertPayrollProfileDto,
} from './dto/payroll.dto';
import { BUILTIN_VARIABLE_CODES, DEFAULT_COMPONENTS, DEFAULT_PARAMETERS, PAYROLL_VARIABLES } from './payroll-catalog';
import { ALLOWANCE_PREFIX, AGGREGATE_GROSS, AGGREGATE_TAXABLE, findComponentsError, resolveParameters } from './payroll-engine';

function notFound(): NotFoundException {
  return new NotFoundException({ message: 'Không tìm thấy mục cấu hình lương', errorCode: ERROR_CODES.PAYROLL_SETTING_NOT_FOUND });
}

export function formulaInvalid(detail: string): BadRequestException {
  return new BadRequestException({ message: `Công thức lương không hợp lệ: ${detail}`, errorCode: ERROR_CODES.PAYROLL_FORMULA_INVALID, errorParams: { detail } });
}

/**
 * 10/12/2026: cau hinh bang luong cua to chuc - tham so phap ly theo ngay hieu luc, thanh phan luong
 * (cong thuc) va ho so thue cua nhan vien. Lan dau mo, to chuc duoc chep bo mac dinh theo luat.
 */
@Injectable()
export class PayrollSettingsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    // 10/12/2026: thung rac - xem trash/hrm-trash.ts.
    private readonly trashService: TrashService,
  ) {}

  /** 10/12/2026: kiem tra lai toan bo cong thuc dang dung (sau khi khoi phuc tham so/thanh phan tu thung rac). */
  async assertFormulasValid(organizationId: string, manager: EntityManager): Promise<void> {
    const error = findComponentsError(await this.activeComponents(organizationId, manager), this.knownNames(await this.parameterCodes(organizationId, manager)));
    if (error) throw formulaInvalid(error);
  }

  /** Chep bo mac dinh neu to chuc chua co; khoa tu van theo to chuc de 2 request dau tien khong chep trung. */
  async ensureDefaults(organizationId: string, manager: EntityManager = this.dataSource.manager): Promise<void> {
    const [components, parameters] = await Promise.all([
      manager.count(SalaryComponent, { where: { organizationId } }),
      manager.count(PayrollParameter, { where: { organizationId } }),
    ]);
    if (components && parameters) return;
    await manager.transaction(async (tx) => {
      await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`payroll-defaults:${organizationId}`]);
      if (!(await tx.count(SalaryComponent, { where: { organizationId } }))) {
        await tx.save(DEFAULT_COMPONENTS.map((component, index) => tx.create(SalaryComponent, { ...component, organizationId, sortOrder: (index + 1) * 10, active: true })));
      }
      if (!(await tx.count(PayrollParameter, { where: { organizationId } }))) {
        await tx.save(DEFAULT_PARAMETERS.map((parameter) => tx.create(PayrollParameter, { ...parameter, organizationId })));
      }
    });
  }

  /** Bien dung duoc trong cong thuc: bien he thong + ma tham so cua to chuc. */
  async getVariables(organizationId: string) {
    await this.ensureDefaults(organizationId);
    const codes = await this.parameterCodes(organizationId);
    return {
      variables: PAYROLL_VARIABLES,
      parameters: [...codes].sort(),
      allowancePrefix: ALLOWANCE_PREFIX,
      functions: ['IF', 'MIN', 'MAX', 'ROUND', 'ABS', 'THUE_LUY_TIEN'],
    };
  }

  async listParameters(organizationId: string) {
    await this.ensureDefaults(organizationId);
    const rows = await this.dataSource.getRepository(PayrollParameter).find({ where: { organizationId }, order: { code: 'ASC', effectiveFrom: 'DESC' } });
    return { rows, current: resolveParameters(rows, toGmt7DateString(new Date())) };
  }

  async createParameter(organizationId: string, dto: CreatePayrollParameterDto): Promise<PayrollParameter> {
    await this.ensureDefaults(organizationId);
    const code = dto.code.trim();
    if (BUILTIN_VARIABLE_CODES.has(code) || code.startsWith(ALLOWANCE_PREFIX)) throw formulaInvalid(`Mã ${code} trùng tên biến hệ thống hoặc tiền tố phụ cấp`);
    const repo = this.dataSource.getRepository(PayrollParameter);
    if (await this.dataSource.getRepository(SalaryComponent).exists({ where: { organizationId, code } })) {
      throw formulaInvalid(`Mã ${code} trùng mã thành phần lương`);
    }
    if (await repo.exists({ where: { organizationId, code, effectiveFrom: dto.effectiveFrom } })) {
      throw new ConflictException({ message: 'Tham số này đã có giá trị cho ngày hiệu lực đó', errorCode: ERROR_CODES.PAYROLL_PARAMETER_EXISTS });
    }
    return repo.save(repo.create({ organizationId, code, effectiveFrom: dto.effectiveFrom, value: dto.value, description: dto.description?.trim() || null }));
  }

  async updateParameter(organizationId: string, id: string, dto: UpdatePayrollParameterDto): Promise<PayrollParameter> {
    const repo = this.dataSource.getRepository(PayrollParameter);
    const row = await repo.findOne({ where: { id, organizationId } });
    if (!row) throw notFound();
    if (dto.value !== undefined) row.value = dto.value;
    if (dto.description !== undefined) row.description = dto.description.trim() || null;
    return repo.save(row);
  }

  /** Xoa 1 moc hieu luc; khong cho xoa moc cuoi cung cua 1 tham so con duoc cong thuc dung. */
  async deleteParameter(organizationId: string, id: string, actorId: string | null = null): Promise<void> {
    const repo = this.dataSource.getRepository(PayrollParameter);
    const row = await repo.findOne({ where: { id, organizationId } });
    if (!row) throw notFound();
    const siblings = await repo.count({ where: { organizationId, code: row.code } });
    if (siblings === 1) {
      const known = await this.parameterCodes(organizationId);
      known.delete(row.code);
      const error = findComponentsError(await this.activeComponents(organizationId), this.knownNames(known));
      if (error) throw formulaInvalid(error);
    }
    // 10/12/2026: chup vao thung rac roi moi xoa.
    await this.dataSource.transaction(async (manager) => {
      await this.trashService.record(manager, { organizationId, entityType: 'payroll_parameter', entityId: row.id, title: row.code, snapshot: { parameter: row }, deletedBy: actorId });
      await manager.delete(PayrollParameter, { id });
    });
  }

  listComponents(organizationId: string): Promise<SalaryComponent[]> {
    return this.ensureDefaults(organizationId).then(() =>
      this.dataSource.getRepository(SalaryComponent).find({ where: { organizationId }, order: { sortOrder: 'ASC', code: 'ASC' } }),
    );
  }

  async createComponent(organizationId: string, dto: CreateSalaryComponentDto): Promise<SalaryComponent> {
    await this.ensureDefaults(organizationId);
    const repo = this.dataSource.getRepository(SalaryComponent);
    const code = dto.code.trim();
    if (await repo.exists({ where: { organizationId, code } })) {
      throw new ConflictException({ message: `Mã thành phần ${code} đã tồn tại`, errorCode: ERROR_CODES.PAYROLL_COMPONENT_CODE_TAKEN });
    }
    const component = repo.create({
      organizationId,
      code,
      name: dto.name.trim(),
      kind: dto.kind,
      formula: dto.formula.trim(),
      taxable: dto.taxable ?? true,
      sortOrder: dto.sortOrder ?? 1000,
      active: dto.active ?? true,
    });
    await this.assertComponentSet(organizationId, component);
    return repo.save(component);
  }

  async updateComponent(organizationId: string, id: string, dto: UpdateSalaryComponentDto): Promise<SalaryComponent> {
    const repo = this.dataSource.getRepository(SalaryComponent);
    const component = await repo.findOne({ where: { id, organizationId } });
    if (!component) throw notFound();
    if (dto.name !== undefined) component.name = dto.name.trim();
    if (dto.kind !== undefined) component.kind = dto.kind;
    if (dto.formula !== undefined) component.formula = dto.formula.trim();
    if (dto.taxable !== undefined) component.taxable = dto.taxable;
    if (dto.sortOrder !== undefined) component.sortOrder = dto.sortOrder;
    if (dto.active !== undefined) component.active = dto.active;
    await this.assertComponentSet(organizationId, component);
    return repo.save(component);
  }

  async deleteComponent(organizationId: string, id: string, actorId: string | null = null): Promise<void> {
    const repo = this.dataSource.getRepository(SalaryComponent);
    const component = await repo.findOne({ where: { id, organizationId } });
    if (!component) throw notFound();
    const remaining = (await this.activeComponents(organizationId)).filter((item) => item.code !== component.code);
    const error = findComponentsError(remaining, this.knownNames(await this.parameterCodes(organizationId)));
    if (error) throw formulaInvalid(error);
    // 10/12/2026: chup vao thung rac roi moi xoa.
    await this.dataSource.transaction(async (manager) => {
      await this.trashService.record(manager, { organizationId, entityType: 'salary_component', entityId: component.id, title: `${component.code} - ${component.name}`, snapshot: { component }, deletedBy: actorId });
      await manager.delete(SalaryComponent, { id });
    });
  }

  listProfiles(organizationId: string): Promise<PayrollProfile[]> {
    return this.dataSource.getRepository(PayrollProfile).find({ where: { organizationId } });
  }

  async upsertProfile(organizationId: string, userId: string, dto: UpsertPayrollProfileDto): Promise<PayrollProfile> {
    const repo = this.dataSource.getRepository(PayrollProfile);
    const profile = (await repo.findOne({ where: { organizationId, userId } })) ?? repo.create({ organizationId, userId });
    profile.dependents = dto.dependents;
    if (dto.taxCode !== undefined) profile.taxCode = dto.taxCode;
    return repo.save(profile);
  }

  async parameterCodes(organizationId: string, manager: EntityManager = this.dataSource.manager): Promise<Set<string>> {
    const rows: { code: string }[] = await manager.query('SELECT DISTINCT code FROM payroll_parameters WHERE organization_id = $1', [organizationId]);
    return new Set(rows.map((row) => row.code));
  }

  knownNames(parameterCodes: Set<string>): Set<string> {
    return new Set([...BUILTIN_VARIABLE_CODES, ...parameterCodes, AGGREGATE_GROSS, AGGREGATE_TAXABLE]);
  }

  async activeComponents(organizationId: string, manager: EntityManager = this.dataSource.manager): Promise<SalaryComponent[]> {
    return manager.find(SalaryComponent, { where: { organizationId, active: true }, order: { sortOrder: 'ASC', code: 'ASC' } });
  }

  /** Kiem tra ca bo thanh phan dang bat sau khi them/sua `changed` - 1 cong thuc sai lam hong ca ky luong. */
  private async assertComponentSet(organizationId: string, changed: SalaryComponent): Promise<void> {
    const others = (await this.activeComponents(organizationId)).filter((item) => item.code !== changed.code);
    const set = changed.active ? [...others, changed] : others;
    const error = findComponentsError(set, this.knownNames(await this.parameterCodes(organizationId)));
    if (error) throw formulaInvalid(error);
  }
}
