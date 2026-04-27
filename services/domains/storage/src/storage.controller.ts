import { Body, Controller, Post, Get, UseGuards, ValidationPipe } from '@nestjs/common';
import { StorageService } from './storage.service';
import { DeleteRequestDto, PublicUrlRequestDto, SignedUrlRequestDto, UploadRequestDto } from './storage.dto';
import { StorageInternalAuthGuard } from './storage-internal-auth.guard';

@Controller()
export class StorageController {
  constructor(private readonly storageService: StorageService) {}

  @Get()
  root() {
    return this.storageService.getRootStatus();
  }

  @Get('docs-endpoints')
  docsEndpoints() {
    return this.storageService.getDocs();
  }

  @Post('storage/public-url')
  @UseGuards(StorageInternalAuthGuard)
  async publicUrl(@Body(ValidationPipe) body: PublicUrlRequestDto) {
    return this.storageService.getPublicUrl(body);
  }

  @Post('storage/signed-url')
  @UseGuards(StorageInternalAuthGuard)
  async signedUrl(@Body(ValidationPipe) body: SignedUrlRequestDto) {
    return this.storageService.getSignedUrl(body);
  }

  @Post('storage/upload')
  @UseGuards(StorageInternalAuthGuard)
  async upload(@Body(ValidationPipe) body: UploadRequestDto) {
    return this.storageService.upload(body);
  }

  @Post('storage/delete')
  @UseGuards(StorageInternalAuthGuard)
  async delete(@Body(ValidationPipe) body: DeleteRequestDto) {
    return this.storageService.delete(body);
  }
}
