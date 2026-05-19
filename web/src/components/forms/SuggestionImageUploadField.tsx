'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { storageApi } from '@collexionis/lib';
import { AlertCircle, Loader2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';

type SuggestionImageUploadFieldProps = {
  label: string;
  value?: string;
  onChange: (url: string) => void;
  scope?: string;
  bucket?: string;
};

type OptimizedImage = {
  base64: string;
  mimeType: string;
  fileName: string;
};

const MAX_INPUT_BYTES = 8 * 1024 * 1024;
const MAX_DIMENSION_PX = 1920;
const PASSTHROUGH_MAX_BYTES = 1_800_000;
const TARGET_OUTPUT_BYTES = 2_000_000;

function getOutputFileName(fileName: string, mimeType: string): string {
  const baseName = fileName.replace(/\.[^.]+$/, '') || 'image';
  const extension = mimeType === 'image/webp' ? 'webp' : mimeType === 'image/jpeg' ? 'jpg' : 'png';
  return `${baseName}.${extension}`;
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('No se pudo procesar la imagen'));
    };
    image.src = objectUrl;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('No se pudo comprimir la imagen'));
        return;
      }
      resolve(blob);
    }, mimeType, quality);
  });
}

async function optimizeImage(file: File): Promise<OptimizedImage> {
  if (file.type === 'image/gif' || file.type === 'image/svg+xml') {
    return {
      base64: await fileToDataUrl(file),
      mimeType: file.type,
      fileName: file.name,
    };
  }

  const image = await loadImageFromFile(file);
  const alreadySmallEnough =
    file.size <= PASSTHROUGH_MAX_BYTES &&
    Math.max(image.width, image.height) <= MAX_DIMENSION_PX;

  if (alreadySmallEnough) {
    return {
      base64: await fileToDataUrl(file),
      mimeType: file.type,
      fileName: file.name,
    };
  }

  const ratio = Math.min(1, MAX_DIMENSION_PX / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * ratio));
  const height = Math.max(1, Math.round(image.height * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar optimización de imagen');
  }

  ctx.drawImage(image, 0, 0, width, height);

  const qualitySteps = [0.92, 0.88, 0.84, 0.8];
  let outputMimeType = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
  let outputBlob = await canvasToBlob(canvas, outputMimeType, qualitySteps[0]);

  for (const quality of qualitySteps) {
    const candidate = await canvasToBlob(canvas, outputMimeType, quality);
    outputBlob = candidate;
    if (candidate.size <= TARGET_OUTPUT_BYTES) {
      break;
    }
  }

  if (outputBlob.size > TARGET_OUTPUT_BYTES) {
    outputMimeType = 'image/webp';
    outputBlob = await canvasToBlob(canvas, outputMimeType, 0.8);
  }

  const optimizedFile = new File([outputBlob], getOutputFileName(file.name, outputMimeType), {
    type: outputMimeType,
  });

  return {
    base64: await fileToDataUrl(optimizedFile),
    mimeType: outputMimeType,
    fileName: optimizedFile.name,
  };
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
        return;
      }
      reject(new Error('No se pudo leer el archivo'));
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo'));
    reader.readAsDataURL(file);
  });
}

export function SuggestionImageUploadField({
  label,
  value,
  onChange,
  scope = 'wikiSuggestionMedia',
  bucket,
}: SuggestionImageUploadFieldProps) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const previewUrl = useMemo(() => value?.trim() || '', [value]);

  const handleFileSelected = async (file?: File | null) => {
    setError('');
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Solo se permiten archivos de imagen');
      return;
    }

    if (file.size > MAX_INPUT_BYTES) {
      setError('La imagen no puede superar 8MB');
      return;
    }

    try {
      setUploading(true);
      const optimized = await optimizeImage(file);
      const result = await storageApi.upload({
        Scope: scope,
        Base64: optimized.base64,
        Bucket: bucket,
        FileName: optimized.fileName,
        MimeType: optimized.mimeType,
        Persist: false,
        MakePublic: true,
      });

      const uploadedUrl = result.PublicUrl || result.SignedUrl;
      if (!uploadedUrl) {
        throw new Error('No se recibió URL de la imagen');
      }

      onChange(uploadedUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al subir imagen');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <label className="text-xs font-medium text-foreground">{label}</label>
      <div className="flex items-center gap-2">
        <Input
          type="url"
          placeholder="https://..."
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          className="text-sm"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
        >
          {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Subir'}
        </Button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleFileSelected(e.target.files?.[0])}
      />

      {previewUrl ? (
        <img
          src={previewUrl}
          alt="preview"
          className="h-20 w-20 rounded border border-border object-cover"
        />
      ) : null}

      {error ? (
        <div className="flex items-center gap-2 rounded border border-destructive/20 bg-destructive/10 p-2 text-xs text-destructive">
          <AlertCircle className="h-3 w-3" />
          {error}
        </div>
      ) : null}
    </div>
  );
}
