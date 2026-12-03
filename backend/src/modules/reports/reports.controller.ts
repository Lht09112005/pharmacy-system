import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ReportsService } from './reports.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';

@Controller('reports')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('revenue')
  @Roles('QUAN_LY')
  getRevenue(
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.reportsService.getRevenueReport(from, to);
  }

  @Get('top-medicines')
  @Roles('QUAN_LY')
  getTopMedicines(
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.reportsService.getTopMedicines(from, to);
  }

  @Get('inventory')
  @Roles('QUAN_LY_KHO', 'QUAN_LY')
  getInventory(
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.reportsService.getInventoryReport(from, to);
  }
}
