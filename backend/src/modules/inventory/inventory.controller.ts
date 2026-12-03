import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { InventoryService } from './inventory.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/decorators/current-user.decorator.js';

@Controller('inventory')
@UseGuards(JwtAuthGuard, RolesGuard)
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get('lots')
  @Roles('BAN_THUOC', 'QUAN_LY_KHO', 'QUAN_LY')
  findLots(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('nearExpiryDays') nearExpiryDays?: string,
  ) {
    return this.inventoryService.findLots(search, status, nearExpiryDays);
  }

  @Get('alerts')
  @Roles('BAN_THUOC', 'QUAN_LY_KHO', 'QUAN_LY')
  getAlerts(@Query('nearExpiryDays') nearExpiryDays?: string) {
    return this.inventoryService.getAlerts(nearExpiryDays);
  }

  @Post('lots/:id/zero-out')
  @Roles('QUAN_LY')
  zeroOutLot(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body?: { reason?: string },
  ) {
    return this.inventoryService.zeroOutLot(id, user, body?.reason);
  }

  @Delete('lots/:id')
  @Roles('QUAN_LY')
  removeLot(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.inventoryService.removeLot(id, user);
  }
}
