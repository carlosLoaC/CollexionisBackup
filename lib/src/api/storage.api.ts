import { getApiBase, httpClient } from './client';
import type {
  StorageDeleteRequest,
  StorageDeleteResponse,
  StoragePublicUrlRequest,
  StoragePublicUrlResponse,
  StorageSignedUrlRequest,
  StorageSignedUrlResponse,
  StorageUploadRequest,
  StorageUploadResponse,
} from '../contracts/storage.contract';

const base = () => getApiBase('storage', 'storage');

export const storageApi = {
  async upload(data: StorageUploadRequest): Promise<StorageUploadResponse> {
    return httpClient.post(`${base()}/upload`, data);
  },

  async getPublicUrl(data: StoragePublicUrlRequest): Promise<StoragePublicUrlResponse> {
    return httpClient.post(`${base()}/public-url`, data);
  },

  async getSignedUrl(data: StorageSignedUrlRequest): Promise<StorageSignedUrlResponse> {
    return httpClient.post(`${base()}/signed-url`, data);
  },

  async delete(data: StorageDeleteRequest): Promise<StorageDeleteResponse> {
    return httpClient.post(`${base()}/delete`, data);
  },
};
