import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  UseGuards,
  UseInterceptors,
  Patch,
  Delete,
  Request,
  Query,
  UploadedFile,
  BadRequestException,
  ParseUUIDPipe,
  HttpCode,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import ResourceService from './resource.service';
import { ResourceFileService } from './resource-file.service';
import CreateListingDto from './dto/create-listing.dto';
import { AuthGuard } from '../auth/auth.guard';
import { VerifiedUserGuard } from '../auth/verified-user.guard';
import {
  MAX_FILE_SIZE_BYTES,
} from './resource-file-validation';

const upload = {
  storage: memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
};

@Controller('resources')
export default class ResourceController {
  constructor(
    private resourceService: ResourceService,
    private fileService: ResourceFileService,
  ) {}

  // ---------------------------------------------------------------- listings

  @Post('listings')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async createListing(@Body() dto: CreateListingDto, @Request() req: any) {
    return this.resourceService.createListing(req.user.id, {
      title: dto.title,
      course: dto.course,
      type: dto.type,
      price: dto.price,
      description: dto.description,
      universityId: dto.universityId,
      stock: dto.stock,
      rightsAttested: dto.rightsAttested,
    });
  }

  @Patch('listings/:id')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async updateListing(
    @Param('id', ParseUUIDPipe) resourceId: string,
    @Body() data: any,
    @Request() req: any,
  ) {
    return this.resourceService.updateListing(resourceId, req.user.id, data);
  }

  @Delete('listings/:id')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async deleteListing(
    @Param('id', ParseUUIDPipe) resourceId: string,
    @Request() req: any,
  ) {
    return this.resourceService.deleteListing(resourceId, req.user.id, req.user.roles);
  }

  @Post('listings/:id/files')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  @UseInterceptors(FileInterceptor('file', upload))
  async uploadFile(
    @Param('id', ParseUUIDPipe) resourceId: string,
    @UploadedFile() file: Express.Multer.File,
    @Request() req: any,
  ) {
    if (!file) {
      throw new BadRequestException('No file provided');
    }
    return this.fileService.upload(resourceId, req.user.id, {
      buffer: file.buffer,
      fileName: file.originalname,
      mimeType: file.mimetype,
    });
  }

  @Post('listings/:id/publish')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  @HttpCode(200)
  async publishListing(
    @Param('id', ParseUUIDPipe) resourceId: string,
    @Request() req: any,
  ) {
    return this.resourceService.publishListing(resourceId, req.user.id);
  }

  @Post('listings/:id/unpublish')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  @HttpCode(200)
  async unpublishListing(
    @Param('id', ParseUUIDPipe) resourceId: string,
    @Request() req: any,
  ) {
    return this.resourceService.unpublishListing(resourceId, req.user.id);
  }

  @Get('listings/mine')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async mySellerListings(@Request() req: any) {
    return this.resourceService.getSellerListings(req.user.id);
  }

  // ------------------------------------------------------------------ public

  @Get('search')
  async search(
    @Query('q') q?: string,
    @Query('course') course?: string,
    @Query('universityId') universityId?: string,
    @Query('minPrice') minPrice?: string,
    @Query('maxPrice') maxPrice?: string,
    @Query('type') type?: string,
    @Query('availability') availability?: 'in_stock' | 'all',
    @Query('sort') sort?: 'newest' | 'cheapest' | 'price-desc',
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.resourceService.searchListings({
      q,
      course,
      universityId,
      minPrice: minPrice ? parseInt(minPrice, 10) : undefined,
      maxPrice: maxPrice ? parseInt(maxPrice, 10) : undefined,
      type,
      availability,
      sort,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 12,
    });
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) resourceId: string, @Request() req: any) {
    return this.resourceService.getPublicListing(resourceId, req.user
      ? { id: req.user.id, roles: req.user.roles ?? [] }
      : undefined);
  }
}
