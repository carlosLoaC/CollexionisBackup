const IMAGE_FALLBACK_ORDER = 10000;

function trimText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : undefined;
}

function toNonNegativeInt(value: unknown, fallback: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return fallback;
  return Math.trunc(parsed);
}

export type NormalizedInventoryImageInput = {
  url: string;
  thumbnailUrl?: string;
  altText?: string;
  caption?: string;
  sortOrder: number;
  isPrimary: boolean;
  visibility: 'PUBLIC' | 'OWNER_ONLY' | 'PRIVATE';
  isShowcase: boolean;
};

export function hasInventoryImageMutation(input: any): boolean {
  const images = input?.InventoryImages ?? input?.inventoryImages;
  const primaryImageUrl = input?.InventoryPrimaryImageUrl ?? input?.inventoryPrimaryImageUrl;
  return Boolean(
    input && (
      Array.isArray(images) ||
      trimText(primaryImageUrl)
    )
  );
}

export function buildInventoryImagesPayload(input: any): NormalizedInventoryImageInput[] {
  const rawInputImages = input?.InventoryImages ?? input?.inventoryImages;
  const rawImages = Array.isArray(rawInputImages) ? rawInputImages : [];
  const inventoryImages = rawImages
    .map((entry: any, index: number) => {
      const url = trimText(entry?.url);
      if (!url) return null;
      return {
        url,
        thumbnailUrl: trimText(entry?.thumbnailUrl),
        altText: trimText(entry?.altText),
        caption: trimText(entry?.caption),
        sortOrder: toNonNegativeInt(entry?.sortOrder, index),
        isPrimary: Boolean(entry?.isPrimary),
        visibility: String(entry?.visibility || 'PUBLIC').trim().toUpperCase() as 'PUBLIC' | 'OWNER_ONLY' | 'PRIVATE',
        isShowcase: entry?.isShowcase !== false,
      };
    })
    .filter(Boolean) as NormalizedInventoryImageInput[];

  const primaryImageUrl = trimText(input?.InventoryPrimaryImageUrl ?? input?.inventoryPrimaryImageUrl);
  if (inventoryImages.length === 0 && primaryImageUrl) {
    inventoryImages.push({
      url: primaryImageUrl,
      thumbnailUrl: undefined,
      altText: undefined,
      caption: undefined,
      sortOrder: 0,
      isPrimary: true,
      visibility: 'PUBLIC',
      isShowcase: true,
    });
  }

  if (primaryImageUrl) {
    const existingPrimary = inventoryImages.find((entry) => entry.url === primaryImageUrl);
    if (existingPrimary) {
      existingPrimary.isPrimary = true;
    } else {
      inventoryImages.unshift({
        url: primaryImageUrl,
        thumbnailUrl: undefined,
        altText: undefined,
        caption: undefined,
        sortOrder: 0,
        isPrimary: true,
        visibility: 'PUBLIC',
        isShowcase: true,
      });
    }
  }

  const deduped = new Map<string, NormalizedInventoryImageInput>();
  for (const image of inventoryImages) {
    const existing = deduped.get(image.url);
    if (!existing) {
      deduped.set(image.url, { ...image });
      continue;
    }

    deduped.set(image.url, {
      ...existing,
      thumbnailUrl: existing.thumbnailUrl || image.thumbnailUrl,
      altText: existing.altText || image.altText,
      caption: existing.caption || image.caption,
      sortOrder: Math.min(existing.sortOrder, image.sortOrder),
      isPrimary: existing.isPrimary || image.isPrimary,
      visibility: existing.visibility || image.visibility,
      isShowcase: existing.isShowcase || image.isShowcase,
    });
  }

  const normalized = Array.from(deduped.values()).sort((left, right) => {
    const leftOrder = left.isPrimary ? -1 : left.sortOrder;
    const rightOrder = right.isPrimary ? -1 : right.sortOrder;
    if (leftOrder !== rightOrder) return leftOrder - rightOrder;
    return left.url.localeCompare(right.url);
  });

  const resolvedPrimaryUrl = primaryImageUrl || normalized.find((entry) => entry.isPrimary)?.url || normalized[0]?.url;

  return normalized.map((entry, index) => ({
    ...entry,
    sortOrder: toNonNegativeInt(entry.sortOrder, index),
    isPrimary: resolvedPrimaryUrl ? entry.url === resolvedPrimaryUrl : index === 0,
  }));
}

export function mapInventoryImageRecord(record: any) {
  return {
    id: String(record?.Id || record?.id || ''),
    url: trimText(record?.Url || record?.url) || '',
    thumbnailUrl: trimText(record?.ThumbnailUrl || record?.thumbnailUrl) || undefined,
    altText: trimText(record?.AltText || record?.altText) || undefined,
    caption: trimText(record?.Caption || record?.caption) || undefined,
    sortOrder: toNonNegativeInt(record?.SortOrder ?? record?.sortOrder, IMAGE_FALLBACK_ORDER),
    isPrimary: Boolean(record?.IsPrimary ?? record?.isPrimary),
    visibility: String(record?.Visibility || record?.visibility || 'PUBLIC').trim().toUpperCase(),
    isShowcase: record?.IsShowcase !== false && record?.isShowcase !== false,
    createdAt: record?.CreatedAt || record?.createdAt,
    updatedAt: record?.UpdatedAt || record?.updatedAt,
  };
}

export function attachInventoryImages<T extends Record<string, any>>(entity: T | null | undefined, relationName = 'inventoryImages'): T | null | undefined {
  if (!entity) return entity;

  const mappedImages = (Array.isArray(entity[relationName]) ? entity[relationName] : [])
    .map((entry: any) => mapInventoryImageRecord(entry))
    .filter((entry: any) => entry.url)
    .sort((left: any, right: any) => {
      if (left.isPrimary !== right.isPrimary) return left.isPrimary ? -1 : 1;
      if (left.sortOrder !== right.sortOrder) return left.sortOrder - right.sortOrder;
      return String(left.id || left.url).localeCompare(String(right.id || right.url));
    });

  const primaryImage = mappedImages.find((entry: any) => entry.isPrimary) || mappedImages[0] || null;

  return {
    ...entity,
    inventoryPrimaryImage: primaryImage,
    inventoryPrimaryImageUrl: primaryImage?.url || null,
    inventoryImages: mappedImages,
  } as T;
}
