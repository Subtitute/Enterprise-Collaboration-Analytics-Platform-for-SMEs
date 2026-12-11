import { IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';

export class CreateDepartmentDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsOptional()
  @IsUUID()
  managerId?: string;

  // 08/12/2026: phong cha (cay phong ban) - null/khong gui = cap cao nhat.
  @IsOptional()
  @IsUUID()
  parentId?: string | null;
}
