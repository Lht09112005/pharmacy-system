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
  GoodsReceiptsService,
  type CreateGoodsReceiptPayload,
  type UpdateGoodsReceiptPayload,
} from './goods-receipts.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/decorators/current-user.decorator.js';

@Controller('goods-receipts')
@UseGuards(JwtAuthGuard, RolesGuard)
export class GoodsReceiptsController {
  constructor(private readonly goodsReceiptsService: GoodsReceiptsService) {}

  @Get()
  @Roles('QUAN_LY_KHO', 'QUAN_LY')
  findAll(@Query('status') status?: string) {
    return this.goodsReceiptsService.findAll(status);
  }

  @Get(':id')
  @Roles('QUAN_LY_KHO', 'QUAN_LY')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.goodsReceiptsService.findOne(id);
  }

  @Post()
  @Roles('QUAN_LY_KHO', 'QUAN_LY')
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() payload: CreateGoodsReceiptPayload,
  ) {
    return this.goodsReceiptsService.create(user.staffId, payload);
  }

  @Patch(':id')
  @Roles('QUAN_LY_KHO', 'QUAN_LY')
  update(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
    @Body() payload: UpdateGoodsReceiptPayload,
  ) {
    return this.goodsReceiptsService.update(id, user.staffId, payload);
  }

  @Post(':id/confirm')
  @HttpCode(HttpStatus.OK)
  @Roles('QUAN_LY')
  confirm(@Param('id', ParseIntPipe) id: number) {
    return this.goodsReceiptsService.confirm(id);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @Roles('QUAN_LY_KHO', 'QUAN_LY')
  cancel(@Param('id', ParseIntPipe) id: number) {
    return this.goodsReceiptsService.cancel(id);
  }
}
