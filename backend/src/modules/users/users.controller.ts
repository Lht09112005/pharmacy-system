import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  UsersService,
  type CreateUserPayload,
  type UpdateUserPayload,
} from './users.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/decorators/current-user.decorator.js';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @Roles('QUAN_LY')
  findAll(@Query('search') search?: string) {
    return this.usersService.findAll(search);
  }

  @Get('pharmacists')
  @Roles('BAN_THUOC', 'QUAN_LY')
  findPharmacists() {
    return this.usersService.findActivePharmacists();
  }

  @Post()
  @Roles('QUAN_LY')
  create(@Body() payload: CreateUserPayload) {
    return this.usersService.create(payload);
  }

  @Patch(':id')
  @Roles('QUAN_LY')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() payload: UpdateUserPayload,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.usersService.update(id, payload, currentUser.staffId);
  }

  @Put(':id/roles')
  @Roles('QUAN_LY')
  updateRoles(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { roles: string[] },
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.usersService.updateRoles(
      id,
      body.roles ?? [],
      currentUser.staffId,
    );
  }
}
