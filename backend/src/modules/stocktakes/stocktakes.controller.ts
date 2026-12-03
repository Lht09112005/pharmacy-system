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
  StocktakesService,
  type ApproveStocktakePayload,
  type CreateStocktakePayload,
  type UpdateStocktakePayload,
} from './stocktakes.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/decorators/current-user.decorator.js';

@Controller('stocktakes')
@UseGuards(JwtAuthGuard, RolesGuard)
export class StocktakesController {
  constructor(private readonly stocktakesService: StocktakesService) {}

  @Get()
  @Roles('QUAN_LY_KHO', 'QUAN_LY')
  findAll(@Query('status') status?: string) {
    return this.stocktakesService.findAll(status);
  }

  @Get(':id')
  @Roles('QUAN_LY_KHO', 'QUAN_LY')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.stocktakesService.findOne(id);
  }

  @Post()
  @Roles('QUAN_LY_KHO', 'QUAN_LY')
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() payload: CreateStocktakePayload,
  ) {
    return this.stocktakesService.create(user.staffId, payload);
  }

  @Patch(':id')
  @Roles('QUAN_LY_KHO', 'QUAN_LY')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() payload: UpdateStocktakePayload,
  ) {
    return this.stocktakesService.update(id, payload);
  }

  @Post(':id/submit')
  @HttpCode(HttpStatus.OK)
  @Roles('QUAN_LY_KHO', 'QUAN_LY')
  submit(@Param('id', ParseIntPipe) id: number) {
    return this.stocktakesService.submit(id);
  }

  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  @Roles('QUAN_LY')
  approve(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
    @Body() payload?: ApproveStocktakePayload,
  ) {
    return this.stocktakesService.approve(id, user.staffId, payload);
  }

  @Post(':id/request-recheck')
  @HttpCode(HttpStatus.OK)
  @Roles('QUAN_LY')
  requestRecheck(@Param('id', ParseIntPipe) id: number) {
    return this.stocktakesService.requestRecheck(id);
  }
}
