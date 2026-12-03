import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  SalesService,
  type CreateSalePayload,
  type UpdateSalePayload,
} from './sales.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/decorators/current-user.decorator.js';

@Controller('sales')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SalesController {
  constructor(private readonly salesService: SalesService) {}

  @Get()
  @Roles('BAN_THUOC', 'QUAN_LY')
  findAll(
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.salesService.findAll(status, search, from, to);
  }

  @Get(':id')
  @Roles('BAN_THUOC', 'QUAN_LY')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.salesService.findOne(id);
  }

  @Post()
  @Roles('BAN_THUOC')
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() payload: CreateSalePayload,
  ) {
    return this.salesService.create(user.staffId, payload);
  }

  @Patch(':id')
  @Roles('BAN_THUOC')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() payload: UpdateSalePayload,
  ) {
    return this.salesService.update(id, payload);
  }

  @Post(':id/confirm')
  @HttpCode(HttpStatus.OK)
  @Roles('BAN_THUOC')
  confirm(@Param('id', ParseIntPipe) id: number) {
    return this.salesService.confirm(id);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @Roles('BAN_THUOC')
  cancel(@Param('id', ParseIntPipe) id: number) {
    return this.salesService.cancel(id);
  }
}
