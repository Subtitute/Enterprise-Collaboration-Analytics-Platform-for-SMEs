import { Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query, Type } from '@nestjs/common';
import { AuthContext } from '@app/common-dto';
import { CurrentUser } from '../decorators/current-user.decorator';
import { TrashService } from './trash.service';

/**
 * 10/12/2026: endpoint thung rac cua 1 service - ai dang nhap cung goi duoc, pham vi do TrashService quyet (TRASH_MANAGE
 * thay tat ca; nguoi khac chi muc minh xoa). Tao theo duong dan rieng moi service (vd 'trash/crm').
 */
export function createTrashController(path: string): Type<unknown> {
  @Controller(path)
  class TrashController {
    constructor(private readonly trashService: TrashService) {}

    @Get()
    list(@CurrentUser() caller: AuthContext, @Query('status') status?: string, @Query('type') type?: string) {
      return this.trashService.list(caller.organizationId, caller, { status, type });
    }

    @Post(':id/restore')
    async restore(@CurrentUser() caller: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
      await this.trashService.restore(caller.organizationId, id, caller);
      return { restored: true };
    }

    @Delete(':id')
    async purge(@CurrentUser() caller: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
      await this.trashService.purge(caller.organizationId, id, caller);
      return { purged: true };
    }
  }
  return TrashController;
}
