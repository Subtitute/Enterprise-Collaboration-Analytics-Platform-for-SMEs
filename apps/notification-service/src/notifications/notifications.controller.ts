import { Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@app/common-guard';
import { AuthContext } from '@app/common-dto';
import { NotificationsService } from './notifications.service';
import { ListNotificationsQueryDto } from './dto/list-notifications-query.dto';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  findAll(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('userId') userId: string,
    // 23/09/2026: pham vi hien thi (to chuc/phong ban/ca nhan) - xem NotificationsService.resolveVisibleUserIds().
    // 08/12/2026: truyen ca ngu canh nguoi goi (pham vi du lieu cua vai tro) thay vi permissions.
    @CurrentUser() caller: AuthContext,
    @Query() query: ListNotificationsQueryDto,
  ) {
    return this.notificationsService.findForUser(organizationId, userId, caller, query);
  }

  // Khai bao TRUOC ':id/read' de tranh nham lan - du Nest phan biet duoc theo so segment
  // ('read-all' la 1 segment, ':id/read' la 2 segment) nen thu tu khong bat buoc, nhung
  // giu ro rang cho de doc.
  @Patch('read-all')
  markAllAsRead(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('userId') userId: string,
  ) {
    return this.notificationsService.markAllAsRead(organizationId, userId);
  }

  @Patch(':id/read')
  markAsRead(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ) {
    return this.notificationsService.markAsRead(organizationId, userId, id);
  }
}
