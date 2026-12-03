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
  PrescriptionsService,
  type CreatePrescriptionPayload,
  type UpdatePrescriptionPayload,
} from './prescriptions.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/decorators/current-user.decorator.js';

@Controller('prescriptions')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PrescriptionsController {
  constructor(private readonly prescriptionsService: PrescriptionsService) {}

  @Get()
  @Roles('BAN_THUOC', 'QUAN_LY')
  findAll(@Query('search') search?: string) {
    return this.prescriptionsService.findAll(search);
  }

  @Get(':id')
  @Roles('BAN_THUOC', 'QUAN_LY')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.prescriptionsService.findOne(id);
  }

  @Post()
  @Roles('BAN_THUOC')
  create(
    @Body() payload: CreatePrescriptionPayload,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.prescriptionsService.create(payload, user.staffId);
  }

  @Patch(':id')
  @Roles('BAN_THUOC')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() payload: UpdatePrescriptionPayload,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.prescriptionsService.update(id, payload, user.staffId);
  }

  @Post(':id/review')
  @HttpCode(HttpStatus.OK)
  @Roles('BAN_THUOC')
  review(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.prescriptionsService.review(id, user.staffId);
  }
}
