import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DepartmentManager } from './department-manager.entity';
import { DepartmentManagersService } from './department-managers.service';

@Module({
  imports: [TypeOrmModule.forFeature([DepartmentManager])],
  providers: [DepartmentManagersService],
  exports: [DepartmentManagersService],
})
export class DepartmentManagersModule {}
