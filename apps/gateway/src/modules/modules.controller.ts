import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { OptionalModule } from '@app/common-dto';

/**
 * 11/12/2026: GET /api/v1/modules - module tuy chon dang bat (ECAP_MODULES). Can dang nhap (JWT middleware cua
 * Gateway chay truoc). Web dung de an menu/trang/nhom quyen, demo-seed dung de bo qua du lieu module tat.
 */
@Controller('modules')
export class ModulesController {
  constructor(private readonly config: ConfigService) {}

  @Get()
  list(): { enabled: OptionalModule[] } {
    return { enabled: this.config.get<OptionalModule[]>('modules') ?? [] };
  }
}
