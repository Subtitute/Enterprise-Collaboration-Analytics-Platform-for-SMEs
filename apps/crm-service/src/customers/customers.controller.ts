import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, RequirePermissions } from '@app/common-guard';
import { AuthContext, PERMISSIONS } from '@app/common-dto';
import { toScopeCaller } from '../user-directory/user-directory';
import { CustomersService } from './customers.service';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';
import { CustomerQueryDto } from './dto/customer-query.dto';

/** Quan ly khach hang (CRM-lite) - Technical_Spec.md muc 16, Wireframe.md muc 12. */
@ApiTags('Customers')
@ApiBearerAuth()
@Controller('customers')
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.CUSTOMER_VIEW)
  findAll(
    @CurrentUser('organizationId') organizationId: string,
    // 17/09/2026: Employee chi thay khach hang minh phu trach. 08/12/2026: truyen ca ngu canh nguoi goi
    // (pham vi du lieu cua vai tro + cac phong ban trong pham vi) thay vi tung truong rieng le.
    @CurrentUser() caller: AuthContext,
    @Query() query: CustomerQueryDto,
  ) {
    return this.customersService.findAll(organizationId, query, toScopeCaller(caller));
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.CUSTOMER_VIEW)
  findOne(@CurrentUser('organizationId') organizationId: string, @CurrentUser() caller: AuthContext, @Param('id') id: string) {
    return this.customersService.findById(organizationId, id, toScopeCaller(caller));
  }

  @Post()
  @RequirePermissions(PERMISSIONS.CUSTOMER_CREATE)
  create(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('userId') actorId: string,
    @Body() dto: CreateCustomerDto,
  ) {
    return this.customersService.create(organizationId, actorId, dto);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.CUSTOMER_UPDATE)
  update(
    @CurrentUser('organizationId') organizationId: string,
    @Param('id') id: string,
    @Body() dto: UpdateCustomerDto,
    // 26/10/2026: chi sua khach hang nam trong pham vi xem cua nguoi goi.
    @CurrentUser() caller: AuthContext,
  ) {
    return this.customersService.update(organizationId, id, dto, toScopeCaller(caller));
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.CUSTOMER_DELETE)
  remove(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('userId') actorId: string,
    @Param('id') id: string,
    // 26/10/2026: chi xoa khach hang nam trong pham vi xem cua nguoi goi.
    @CurrentUser() caller: AuthContext,
  ) {
    return this.customersService.remove(organizationId, actorId, id, toScopeCaller(caller));
  }
}
