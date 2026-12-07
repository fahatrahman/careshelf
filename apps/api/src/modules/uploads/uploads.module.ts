import { Controller, Module, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { MAX_IMAGE_BYTES } from '@careshelf/contracts';
import { Auth } from '../../common/auth';
import { BadRequest } from '../../common/errors';
import { ImageStorageService } from '../../integrations/images/image-storage.service';

@Controller('uploads')
export class UploadsController {
  constructor(private readonly images: ImageStorageService) {}

  @Post('images')
  @Auth('verified')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_BYTES, files: 1 } }))
  async upload(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw BadRequest('NO_FILE', 'Choose an image to upload');
    return { url: await this.images.store(file) };
  }
}

@Module({ controllers: [UploadsController] })
export class UploadsModule {}
