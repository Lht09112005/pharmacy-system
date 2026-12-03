import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  SuppliersService,
  type CreateSupplierPayload,
  type UpdateSupplierPayload,
} from './suppliers.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';

@Controller('suppliers')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SuppliersController {
  constructor(private readonly suppliersService: SuppliersService) {}

  @Get()
  @Roles('QUAN_LY', 'QUAN_LY_KHO')
  findAll(@Query('search') search?: string) {
    return this.suppliersService.findAll(search);
  }

  @Post()
  @Roles('QUAN_LY')
  create(@Body() payload: CreateSupplierPayload) {
    return this.suppliersService.create(payload);
  }

  @Patch(':id')
  @Roles('QUAN_LY')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() payload: UpdateSupplierPayload,
  ) {
    return this.suppliersService.update(id, payload);
  }
}
