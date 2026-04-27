import { storageApi } from '@/utils/api-wrapper';

type Options = {
  bucket: string;
  scope: string;
  fileNamePrefix?: string;
};

/**
 * Picks an image from the library and uploads it via storageApi.upload.
 * Returns the public/signed URL, or null if the user cancels.
 */
export async function pickAndUploadImage({ bucket, scope, fileNamePrefix = 'suggestion' }: Options): Promise<string | null> {
  const imagePicker = await import('expo-image-picker').catch(() => null);
  if (!imagePicker) throw new Error('expo-image-picker no disponible');

  const permission = await imagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) throw new Error('Permiso de multimedia denegado');

  const result = await imagePicker.launchImageLibraryAsync({
    mediaTypes: imagePicker.MediaTypeOptions.Images,
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.9,
    base64: true,
  });
  if (result.canceled || !result.assets?.[0]) return null;

  const asset = result.assets[0];
  if (!asset.base64) throw new Error('No se pudo leer la imagen');

  const mimeType = asset.mimeType || 'image/jpeg';
  const upload = await storageApi.upload({
    scope,
    base64: `data:${mimeType};base64,${asset.base64}`,
    bucket,
    mimeType,
    fileName: asset.fileName || `${fileNamePrefix}-${Date.now()}.jpg`,
    persist: false,
    makePublic: true,
  });
  const url = (upload as any).publicUrl || (upload as any).signedUrl;
  if (!url) throw new Error('Storage no devolvió URL');
  return url;
}
