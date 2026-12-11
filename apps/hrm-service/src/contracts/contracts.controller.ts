import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, RequirePermissions } from '@app/common-guard';
import { AuthContext, PERMISSIONS } from '@app/common-dto';
import { toScopeCaller } from '../user-directory/user-directory';
import { ContractQueryDto, CreateAppendixDto, CreateContractDto, TerminateContractDto, UpdateContractDto } from './dto/contracts.dto';
import { ContractsService } from './contracts.service';

/** 10/12/2026: hop dong lao dong va phu luc. */
@ApiTags('Contracts')
@ApiBearerAuth()
@Controller('contracts')
export class ContractsController {
  constructor(private readonly contractsService: ContractsService) {}

  /** Hop dong cua chinh minh - nguoi lao dong luon duoc xem hop dong da ky. */
  @Get('me')
  mine(@CurrentUser('organizationId') organizationId: string, @CurrentUser('userId') userId: string) {
    return this.contractsService.mine(organizationId, userId);
  }

  @Get()
  @RequirePermissions(PERMISSIONS.CONTRACT_VIEW)
  list(@CurrentUser('organizationId') organizationId: string, @Query() query: ContractQueryDto, @CurrentUser() caller: AuthContext) {
    return this.contractsService.list(organizationId, query, toScopeCaller(caller));
  }

  @Get(':id')
  get(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string, @CurrentUser() caller: AuthContext) {
    return this.contractsService.get(organizationId, id, toScopeCaller(caller));
  }

  @Post()
  @RequirePermissions(PERMISSIONS.CONTRACT_MANAGE)
  create(@CurrentUser('organizationId') organizationId: string, @CurrentUser('userId') actorId: string, @Body() dto: CreateContractDto) {
    return this.contractsService.create(organizationId, actorId, dto);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.CONTRACT_MANAGE)
  update(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateContractDto) {
    return this.contractsService.update(organizationId, id, dto);
  }

  @Post(':id/appendices')
  @RequirePermissions(PERMISSIONS.CONTRACT_MANAGE)
  addAppendix(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('userId') actorId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateAppendixDto,
  ) {
    return this.contractsService.addAppendix(organizationId, id, actorId, dto);
  }

  @Post(':id/terminate')
  @RequirePermissions(PERMISSIONS.CONTRACT_MANAGE)
  terminate(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TerminateContractDto) {
    return this.contractsService.terminate(organizationId, id, dto);
  }
}
