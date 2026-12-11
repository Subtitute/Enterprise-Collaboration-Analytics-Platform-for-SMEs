import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, RequirePermissions } from '@app/common-guard';
import { PERMISSIONS } from '@app/common-dto';
import { PipelinesService } from './pipelines.service';
import { CreatePipelineDto, RemoveStageQueryDto, ReorderStagesDto, StageInputDto, UpdatePipelineDto, UpdateStageDto } from './dto/pipeline.dto';

/** 10/12/2026: quy trinh ban hang tu cau hinh - ai xem deal cung xem duoc quy trinh; sua can PIPELINE_MANAGE. */
@ApiTags('Pipelines')
@ApiBearerAuth()
@Controller('pipelines')
export class PipelinesController {
  constructor(private readonly pipelinesService: PipelinesService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.DEAL_VIEW)
  list(@CurrentUser('organizationId') organizationId: string) {
    return this.pipelinesService.list(organizationId);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.PIPELINE_MANAGE)
  create(@CurrentUser('organizationId') organizationId: string, @Body() dto: CreatePipelineDto) {
    return this.pipelinesService.create(organizationId, dto);
  }

  @Patch('stages/:stageId')
  @RequirePermissions(PERMISSIONS.PIPELINE_MANAGE)
  updateStage(@CurrentUser('organizationId') organizationId: string, @Param('stageId', ParseUUIDPipe) stageId: string, @Body() dto: UpdateStageDto) {
    return this.pipelinesService.updateStage(organizationId, stageId, dto);
  }

  @Delete('stages/:stageId')
  @RequirePermissions(PERMISSIONS.PIPELINE_MANAGE)
  removeStage(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('userId') actorId: string,
    @Param('stageId', ParseUUIDPipe) stageId: string,
    @Query() query: RemoveStageQueryDto,
  ) {
    return this.pipelinesService.removeStage(organizationId, stageId, actorId, query.moveTo);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.PIPELINE_MANAGE)
  update(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePipelineDto) {
    return this.pipelinesService.update(organizationId, id, dto);
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.PIPELINE_MANAGE)
  remove(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.pipelinesService.remove(organizationId, id);
  }

  @Post(':id/stages')
  @RequirePermissions(PERMISSIONS.PIPELINE_MANAGE)
  addStage(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: StageInputDto) {
    return this.pipelinesService.addStage(organizationId, id, dto);
  }

  @Put(':id/stages/order')
  @RequirePermissions(PERMISSIONS.PIPELINE_MANAGE)
  reorder(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReorderStagesDto) {
    return this.pipelinesService.reorder(organizationId, id, dto.stageIds);
  }
}
