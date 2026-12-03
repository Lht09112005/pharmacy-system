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
  CustomersService,
  type CreateCustomerPayload,
  type UpdateCustomerPayload,
} from './customers.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';

@Controller('customers')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Get()
  @Roles('BAN_THUOC', 'QUAN_LY')
  findAll(@Query('search') search?: string) {
    return this.customersService.findAll(search);
  }

  @Post()
  @Roles('BAN_THUOC', 'QUAN_LY')
  create(@Body() payload: CreateCustomerPayload) {
    return this.customersService.create(payload);
  }

  @Patch(':id')
  @Roles('BAN_THUOC', 'QUAN_LY')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() payload: UpdateCustomerPayload,
  ) {
    return this.customersService.update(id, payload);
  }
}
