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

export type NormalizedCatalogImageInput = {
  url: string;
  thumbnailUrl?: string;
  altText?: string;
  caption?: string;
  sortOrder: number;
  isPrimary: boolean;
};

export function hasCatalogImageMutation(input: any): boolean {
  return Boolean(
    input && (
      Array.isArray(input.catalogImages) ||
      trimText(input.primaryImageUrl) ||
      trimText(input.imageUrl) ||
      trimText(input.thumbnailUrl)
    )
  );
}

export function buildCatalogImagesPayload(input: any): NormalizedCatalogImageInput[] {
  const rawImages = Array.isArray(input?.catalogImages) ? input.catalogImages : [];
  const catalogImages = rawImages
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
      };
    })
    .filter(Boolean) as NormalizedCatalogImageInput[];

  const primaryImageUrl = trimText(input?.primaryImageUrl) || trimText(input?.imageUrl);
  const legacyThumbnailUrl = trimText(input?.thumbnailUrl);

  if (catalogImages.length === 0 && primaryImageUrl) {
    catalogImages.push({
      url: primaryImageUrl,
      thumbnailUrl: legacyThumbnailUrl,
      altText: undefined,
      caption: undefined,
      sortOrder: 0,
      isPrimary: true,
    });
  }

  if (primaryImageUrl) {
    const existingPrimary = catalogImages.find((entry) => entry.url === primaryImageUrl);
    if (existingPrimary) {
      existingPrimary.isPrimary = true;
      if (!existingPrimary.thumbnailUrl && legacyThumbnailUrl) {
        existingPrimary.thumbnailUrl = legacyThumbnailUrl;
      }
    } else {
      catalogImages.unshift({
        url: primaryImageUrl,
        thumbnailUrl: legacyThumbnailUrl,
        altText: undefined,
        caption: undefined,
        sortOrder: 0,
        isPrimary: true,
      });
    }
  }

  const deduped = new Map<string, NormalizedCatalogImageInput>();
  for (const image of catalogImages) {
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

export function mapCatalogImageRecord(record: any) {
  return {
    id: String(record?.id || record?.Id || ''),
    url: trimText(record?.url || record?.Url) || '',
    thumbnailUrl: trimText(record?.thumbnailUrl || record?.ThumbnailUrl) || undefined,
    altText: trimText(record?.altText || record?.AltText) || undefined,
    caption: trimText(record?.caption || record?.Caption) || undefined,
    sortOrder: toNonNegativeInt(record?.sortOrder ?? record?.SortOrder, IMAGE_FALLBACK_ORDER),
    isPrimary: Boolean(record?.isPrimary ?? record?.IsPrimary),
    createdAt: record?.createdAt || record?.CreatedAt,
    updatedAt: record?.updatedAt || record?.UpdatedAt,
  };
}

export function attachCatalogImages<T extends Record<string, any>>(entity: T | null | undefined, relationName = 'catalogImages'): T | null | undefined {
  if (!entity) return entity;

  const mappedImages = (Array.isArray(entity[relationName]) ? entity[relationName] : [])
    .map((entry: any) => mapCatalogImageRecord(entry))
    .filter((entry: any) => entry.url)
    .sort((left: any, right: any) => {
      if (left.isPrimary !== right.isPrimary) return left.isPrimary ? -1 : 1;
      if (left.sortOrder !== right.sortOrder) return left.sortOrder - right.sortOrder;
      return String(left.id || left.url).localeCompare(String(right.id || right.url));
    });

  const primaryImage = mappedImages.find((entry: any) => entry.isPrimary) || mappedImages[0] || null;

  return {
    ...entity,
    primaryImage,
    primaryImageUrl: primaryImage?.url || entity.imageUrl || entity.thumbnailUrl || null,
    images: mappedImages,
    imageUrl: primaryImage?.url || entity.imageUrl || null,
    thumbnailUrl: primaryImage?.thumbnailUrl || entity.thumbnailUrl || null,
  } as T;
}