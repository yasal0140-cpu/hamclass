import {
  Controller,
  Post,
  UseGuards,
  Request,
  UploadedFile,
  BadRequestException,
  Get,
  Param,
  Res,
  Delete,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { AuthGuard } from '../auth/auth.guard';
import { RateLimit } from '../security/rate-limit.decorator';
import AvatarService from './avatar.service';

const upload = {
  storage: memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (
    req: any,
    file: Express.Multer.File,
    cb: (error: Error | null, acceptFile: boolean) => void,
  ) => {
    if (
      !file.mimetype ||
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)
    ) {
      return cb(
        new BadRequestException('Only JPEG, PNG, and WebP images are allowed'),
        false,
      );
    }
    cb(null, true);
  },
};

@Controller('avatar')
export default class AvatarController {
  constructor(private avatarService: AvatarService) {}

  @Post('upload')
  @UseGuards(AuthGuard)
  @RateLimit({ name: 'uploads:avatar', limit: 20, windowMs: 60 * 60_000 })
  @UseInterceptors(FileInterceptor('avatar', upload))
  async uploadAvatar(
    @UploadedFile() file: Express.Multer.File,
    @Request() req: any,
  ) {
    if (!file) {
      throw new BadRequestException('No avatar file provided');
    }

    return this.avatarService.uploadAvatar(
      req.user.id,
      file.buffer,
      file.mimetype,
      file.originalname,
    );
  }

  @Delete('me')
  @UseGuards(AuthGuard)
  async deleteAvatar(@Request() req: any) {
    return this.avatarService.deleteAvatar(req.user.id);
  }

  @Get(':key')
  async serveAvatar(@Param('key') key: string, @Res() res: any) {
    const avatar = await this.avatarService.getAvatar(key);
    if (!avatar) {
      throw new BadRequestException('Avatar not found');
    }

    res.set({
      'Content-Type': avatar.contentType,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=86400',
    });
    return res.send(avatar.buffer);
  }
}
