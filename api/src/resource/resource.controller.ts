import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  UseGuards,
  Patch,
  Delete,
} from '@nestjs/common';
import ResourceService from './resource.service';
import CreateResourceDto from './dto/create-resource.dto';
import { AuthGuard } from '../auth/auth.guard';

@Controller('api/resources')
export default class ResourceController {
  constructor(private resourceService: ResourceService) {}

  @Post()
  @UseGuards(AuthGuard)
  async create(@Body() dto: CreateResourceDto) {
    return this.resourceService.createSeller({
      sellerId: dto.userId,
      title: dto.title,
      course: dto.course,
      type: dto.type,
      condition: dto.condition,
      price: dto.price,
      isDigital: dto.isDigital,
      description: dto.description,
    });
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
  @UseGuards(AuthGuard)
  async update(@Param('id') resourceId: string, @Body() data: any) {
    return this.resourceService.update(resourceId, data);
  }

  @Delete(':id')
  @UseGuards(AuthGuard)
  async remove(@Param('id') resourceId: string) {
    return this.resourceService.delete(resourceId);
  }
}