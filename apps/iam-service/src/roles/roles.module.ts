import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Role } from '../entities/role.entity';
import { Permission } from '../entities/permission.entity';
import { RolePermissionChangeLog } from '../entities/role-permission-change-log.entity';
import { RolesService } from './roles.service';
import { RolesController } from './roles.controller';
import { PermissionsSeederService } from './permissions-seeder.service';
import { OutboxModule } from '../outbox/outbox.module';

@Module({
  // 08/12/2026: OutboxModule - doi pham vi vai tro phat USER_ROLES_CHANGED (RolesService.update()).
  imports: [TypeOrmModule.forFeature([Role, Permission, RolePermissionChangeLog]), OutboxModule],
  providers: [RolesService, PermissionsSeederService],
  controllers: [RolesController],
  exports: [RolesService],
})
export class RolesModule {}
