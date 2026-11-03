import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  UseGuards,
  Patch,
  Delete,
  Request,
} from '@nestjs/common';
import ResourceService from './resource.service';
import CreateResourceDto from './dto/create-resource.dto';
import { AuthGuard } from '../auth/auth.guard';
import { VerifiedUserGuard } from '../auth/verified-user.guard';

@Controller('resources')
export default class ResourceController {
  constructor(private resourceService: ResourceService) {}

  @Post()
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async create(@Body() dto: CreateResourceDto, @Request() req: any) {
    return this.resourceService.createSeller({
      sellerId: req.user.id,
      title: dto.title,
      course: dto.course,
      type: dto.type,
      condition: dto.condition,
      price: dto.price,
      isDigital: dto.isDigital,
      description: dto.description,
    });
  }

  @Post(':id/orders')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async createOrder(
    @Param('id') resourceId: string,
    @Body() body: { idempotencyKey: string },
    @Request() req: any,
  ) {
    return this.resourceService.createOrder(
      req.user.id,
      resourceId,
      body.idempotencyKey,
    );
  }

  @Get()
  @UseGuards(AuthGuard)
  async findAll() {
    return this.resourceService.findAll();
  }

  @Get('course/:course')
  @UseGuards(AuthGuard)
  async findByCourse(@Param('course') course: string) {
    return this.resourceService.findByCourse(course);
  }

  @Get(':id')
  @UseGuards(AuthGuard)
  async findOne(@Param('id') resourceId: string) {
    return this.resourceService.findById(resourceId);
  }

  @Patch(':id')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async update(
    @Param('id') resourceId: string,
    @Body() data: any,
    @Request() req: any,
  ) {
    return this.resourceService.update(resourceId, req.user.id, data);
  }

  @Delete(':id')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async remove(@Param('id') resourceId: string, @Request() req: any) {
    return this.resourceService.delete(resourceId, req.user.id);
  }
}
