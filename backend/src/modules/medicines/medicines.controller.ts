import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  MedicinesService,
  type CreateMedicinePayload,
  type UpdateMedicinePayload,
} from './medicines.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/decorators/current-user.decorator.js';

@Controller('medicines')
@UseGuards(JwtAuthGuard, RolesGuard)
export class MedicinesController {
  constructor(private readonly medicinesService: MedicinesService) {}

  @Get()
  @Roles('BAN_THUOC', 'QUAN_LY_KHO', 'QUAN_LY')
  findAll(
    @Query('search') search?: string,
    @Query('activeOnly') activeOnly?: string,
  ) {
    return this.medicinesService.findAll(search, activeOnly);
  }

  @Get(':id')
  @Roles('BAN_THUOC', 'QUAN_LY_KHO', 'QUAN_LY')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.medicinesService.findOne(id);
  }

  @Get(':id/availability')
  @Roles('BAN_THUOC', 'QUAN_LY_KHO', 'QUAN_LY')
  getAvailability(@Param('id', ParseIntPipe) id: number) {
    return this.medicinesService.getAvailability(id);
  }

  @Post()
  @Roles('QUAN_LY', 'QUAN_LY_KHO')
  create(
    @Body() payload: CreateMedicinePayload,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.medicinesService.create(payload, user);
  }

  @Patch(':id')
  @Roles('QUAN_LY', 'QUAN_LY_KHO')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() payload: UpdateMedicinePayload,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.medicinesService.update(id, payload, user);
  }

  @Post(':id/approve-status')
  @Roles('QUAN_LY')
  approveStatus(@Param('id', ParseIntPipe) id: number) {
    return this.medicinesService.approveStatusChange(id);
  }

  @Post(':id/reject-status')
  @Roles('QUAN_LY', 'QUAN_LY_KHO')
  rejectStatus(@Param('id', ParseIntPipe) id: number) {
    return this.medicinesService.rejectStatusChange(id);
  }

  @Delete(':id')
  @Roles('QUAN_LY', 'QUAN_LY_KHO')
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.medicinesService.remove(id, user);
  }
}
