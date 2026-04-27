import { StorageController } from '../src/storage.controller';
import { StorageService } from '../src/storage.service';
import { DeleteRequestDto, PublicUrlRequestDto, SignedUrlRequestDto, UploadRequestDto } from '../src/storage.dto';

describe('StorageController', () => {
  const storageService = {
    getRootStatus: jest.fn(),
    getDocs: jest.fn(),
    assertAuthorized: jest.fn(),
    getPublicUrl: jest.fn(),
    getSignedUrl: jest.fn(),
    upload: jest.fn(),
    delete: jest.fn(),
  };

  let controller: StorageController;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new StorageController(storageService as unknown as StorageService);
  });

  it('delegates root and docs endpoints', async () => {
    storageService.getRootStatus.mockReturnValue({ service: 'storage' });
    storageService.getDocs.mockReturnValue({ endpoints: {} });

    expect(controller.root()).toEqual({ service: 'storage' });
    expect(controller.docsEndpoints()).toEqual({ endpoints: {} });
  });

  it('asserts authorization for public-url endpoint', async () => {
    storageService.getPublicUrl.mockResolvedValue({ publicUrl: 'https://cdn.example/file.png' });

    const payload: PublicUrlRequestDto = { path: 'a/b/file.png' };
    await expect(controller.publicUrl(payload)).resolves.toEqual({ publicUrl: 'https://cdn.example/file.png' });
    expect(storageService.getPublicUrl).toHaveBeenCalledWith(payload);
  });

  it('delegates signed-url/upload/delete', async () => {
    const signedUrlPayload: SignedUrlRequestDto = { path: 'a' };
    const uploadPayload: UploadRequestDto = { file: 'base64', path: 'x' };
    const deletePayload: DeleteRequestDto = { path: 'x' };

    storageService.getSignedUrl.mockResolvedValue({ signedUrl: 'https://signed' });
    storageService.upload.mockResolvedValue({ storagePath: 'x' });
    storageService.delete.mockResolvedValue({ deleted: true });

    await controller.signedUrl(signedUrlPayload);
    await controller.upload(uploadPayload);
    await controller.delete(deletePayload);

    expect(storageService.getSignedUrl).toHaveBeenCalledWith(signedUrlPayload);
    expect(storageService.upload).toHaveBeenCalledWith(uploadPayload);
    expect(storageService.delete).toHaveBeenCalledWith(deletePayload);
  });
});
