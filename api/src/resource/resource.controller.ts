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
  Res,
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
import { assertPermission } from '../auth/permissions';
import { RateLimit } from '../security/rate-limit.decorator';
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
  @RateLimit({ name: 'uploads:resource', limit: 30, windowMs: 60 * 60_000 })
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

  // ------------------------------------------------------------------ orders

  @Post('orders')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  @RateLimit({ name: 'resources:orders', limit: 30, windowMs: 60_000 })
  async createOrder(
    @Body() body: { resourceId?: string; idempotencyKey?: string },
    @Request() req: any,
  ) {
    if (!body.resourceId || !body.idempotencyKey) {
      throw new BadRequestException('resourceId and idempotencyKey are required');
    }
    return this.resourceService.createOrder(
      req.user.id,
      body.resourceId,
      body.idempotencyKey,
    );
  }

  @Get('purchases')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async myPurchases(@Request() req: any) {
    return this.resourceService.getPurchases(req.user.id);
  }

  @Get('listings/orders/mine')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async mySellerOrders(@Request() req: any) {
    return this.resourceService.getSellerOrders(req.user.id);
  }

  @Post('orders/:orderId/download-url')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  @RateLimit({ name: 'resources:download-url', limit: 60, windowMs: 60_000 })
  async issueDownloadUrl(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() body: { ttlMinutes?: number; fileId?: string },
    @Request() req: any,
  ) {
    return this.resourceService.issueDownloadUrl(
      orderId,
      req.user.id,
      body.ttlMinutes,
      body.fileId,
    );
  }

  // The signed token itself authenticates the buyer; the route is public so a
  // freshly minted link works even if the session cookie has expired.
  @Get('downloads/:token')
  @RateLimit({ name: 'resources:downloads', limit: 60, windowMs: 60_000 })
  async downloadByToken(
    @Param('token') token: string,
    @Request() req: any,
    @Res() res: any,
  ) {
    const download = await this.resourceService.downloadByToken(
      token,
      req.user?.id,
    );
    const safeName = download.fileName.replace(/[\r\n"\\]/g, '_');
    res.set({
      'Content-Disposition': `attachment; filename="${encodeURIComponent(safeName)}"; filename*=UTF-8''${encodeURIComponent(safeName)}`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
      'Content-Type': download.mimeType || 'application/octet-stream',
    });
    return res.send(download.buffer);
  }

  // -------------------------------------------------------------- moderation

  @Get('moderation')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async moderationQueue(
    @Query('status') status?: string,
    @Request() req?: any,
  ) {
    assertPermission(req.user.roles ?? [], 'resources:moderate');
    return this.resourceService.listForModeration(
      status ? status.split(',').filter(Boolean) : undefined,
    );
  }

  @Post('listings/:id/hide')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  @HttpCode(200)
  async hideListing(
    @Param('id', ParseUUIDPipe) resourceId: string,
    @Body() body: { reason?: string },
    @Request() req: any,
  ) {
    return this.resourceService.moderateListing(
      resourceId,
      'hide',
      req.user.id,
      req.user.roles ?? [],
      body.reason,
    );
  }

  @Post('listings/:id/reject')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  @HttpCode(200)
  async rejectListing(
    @Param('id', ParseUUIDPipe) resourceId: string,
    @Body() body: { reason?: string },
    @Request() req: any,
  ) {
    return this.resourceService.moderateListing(
      resourceId,
      'reject',
      req.user.id,
      req.user.roles ?? [],
      body.reason,
    );
  }

  @Post('listings/:id/restore')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  @HttpCode(200)
  async restoreListing(
    @Param('id', ParseUUIDPipe) resourceId: string,
    @Body() body: { reason?: string },
    @Request() req: any,
  ) {
    return this.resourceService.moderateListing(
      resourceId,
      'restore',
      req.user.id,
      req.user.roles ?? [],
      body.reason,
    );
  }

  // ------------------------------------------------------------------ public

  @Get('search')
  @RateLimit({ name: 'search:resources', limit: 120, windowMs: 60_000 })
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
