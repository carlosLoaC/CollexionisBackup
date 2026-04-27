type ImageSignature = {
  mime: string;
  bytes: number[];
  offset?: number;
};

const IMAGE_SIGNATURES: ImageSignature[] = [
  { mime: 'image/jpeg', bytes: [0xff, 0xd8, 0xff] },
  { mime: 'image/png', bytes: [0x89, 0x50, 0x4e, 0x47] },
  { mime: 'image/gif', bytes: [0x47, 0x49, 0x46, 0x38] },
  { mime: 'image/webp', bytes: [0x52, 0x49, 0x46, 0x46] },
  { mime: 'image/bmp', bytes: [0x42, 0x4d] },
  { mime: 'image/tiff', bytes: [0x49, 0x49, 0x2a, 0x00] },
  { mime: 'image/tiff', bytes: [0x4d, 0x4d, 0x00, 0x2a] },
  { mime: 'image/heic', bytes: [0x66, 0x74, 0x79, 0x70], offset: 4 },
  { mime: 'image/heif', bytes: [0x66, 0x74, 0x79, 0x70], offset: 4 },
];

function normalizeMime(value?: string): string {
  const mime = String(value || '').trim().toLowerCase();
  if (mime === 'image/jpg' || mime === 'image/pjpeg') return 'image/jpeg';
  return mime;
}

function hasSignature(header: Uint8Array, signature: ImageSignature): boolean {
  const offset = signature.offset || 0;
  if (header.length < offset + signature.bytes.length) return false;
  return signature.bytes.every((byte, index) => header[offset + index] === byte);
}

async function sniffImageMime(file: File): Promise<string | null> {
  const header = new Uint8Array(await file.slice(0, 32).arrayBuffer());

  const isWebp =
    header.length >= 12 &&
    hasSignature(header, { mime: 'image/webp', bytes: [0x52, 0x49, 0x46, 0x46] }) &&
    hasSignature(header, { mime: 'image/webp', bytes: [0x57, 0x45, 0x42, 0x50], offset: 8 });
  if (isWebp) return 'image/webp';

  const found = IMAGE_SIGNATURES.find((signature) => hasSignature(header, signature));
  return found?.mime || null;
}

async function ensureBrowserDecodesImage(file: File): Promise<void> {
  if (typeof window === 'undefined') return;

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      bitmap.close();
      return;
    } catch {
      // Fall through to the Image element path for wider compatibility.
    }
  }

  await new Promise<void>((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve();
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('No se pudo abrir la imagen. El archivo parece estar corrupto.'));
    };
    image.src = objectUrl;
  });
}

export async function assertValidImageFile(file: File): Promise<void> {
  const declaredMime = normalizeMime(file.type);
  if (!declaredMime.startsWith('image/')) {
    throw new Error('Solo se permiten archivos de imagen');
  }

  const detectedMime = await sniffImageMime(file);
  if (!detectedMime) {
    throw new Error('No se pudo validar la imagen. El archivo puede estar corrupto.');
  }

  if (declaredMime && normalizeMime(detectedMime) !== declaredMime) {
    throw new Error('El archivo no coincide con el tipo de imagen declarado.');
  }

  await ensureBrowserDecodesImage(file);
}
