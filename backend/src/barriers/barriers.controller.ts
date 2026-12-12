import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  AuthGuard,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { BarriersService } from './barriers.service.js';
import { CreateBarrierDto } from './dto/create-barrier.dto.js';
import { CreateVerificationDto } from './dto/create-verification.dto.js';

@Controller()
export class BarriersController {
  constructor(private readonly barriers: BarriersService) {}

  @Get('meta/categories')
  categories() {
    return this.barriers.listCategories();
  }

  @Get('meta/statuses')
  statuses() {
    return this.barriers.listStatuses();
  }

  @Get('barriers')
  list(
    @Query('lat') latRaw?: string,
    @Query('lng') lngRaw?: string,
    @Query('radiusMeters') radiusRaw?: string,
    @Query('statusCode') statusCode?: string,
  ) {
    return this.barriers.listNearby(
      Number(latRaw),
      Number(lngRaw),
      radiusRaw ? Number(radiusRaw) : 500,
      statusCode,
    );
  }

  @Get('barriers/:id')
  getOne(@Param('id') id: string) {
    return this.barriers.getById(id);
  }

  @Post('barriers')
  @UseGuards(AuthGuard)
  create(@Session() session: UserSession, @Body() body: CreateBarrierDto) {
    return this.barriers.create({
      ...body,
      userId: session.user.id,
    });
  }

  @Get('barriers/:id/verifications')
  listVerifications(@Param('id') id: string) {
    return this.barriers.listVerifications(id);
  }

  @Post('barriers/:id/verifications')
  @UseGuards(AuthGuard)
  createVerification(
    @Param('id', ParseUUIDPipe) id: string,
    @Session() session: UserSession,
    @Body() body: CreateVerificationDto,
  ) {
    return this.barriers.createVerification({
      ...body,
      barrierId: id,
      userId: session.user.id,
    });
  }
}
