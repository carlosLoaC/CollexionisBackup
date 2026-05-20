/**
 * Inventory helpers — PURE computed accessors over PascalCase contract types.
 * NOT normalizers, NOT mappers, NOT case-renamers.
 * Use these to avoid spreading the same trivial OR-chain across consumers.
 */

import type {
  UserCollectionResponse,
  UserItemResponse,
} from '../contracts/inventory.contracts';

export function userCollectionDisplayName(c: UserCollectionResponse): string {
  return c.Nickname || c.Collection?.Name || 'Collection';
}

export function userCollectionPrimaryImageUrl(c: UserCollectionResponse): string | undefined {
  return (
    c.InventoryPrimaryImageUrl ||
    c.InventoryImages?.[0]?.url ||
    c.Collection?.PrimaryImageUrl ||
    c.Collection?.ImageUrl ||
    undefined
  );
}

export function userCollectionImages(c: UserCollectionResponse): string[] {
  const arr = Array.isArray(c.InventoryImages) ? c.InventoryImages : [];
  return arr.map((e) => String(e?.url || '').trim()).filter(Boolean);
}

export function userCollectionIsEditable(c: UserCollectionResponse): boolean {
  return c.Status !== 'Trading';
}

export function userCollectionPublisherName(c: UserCollectionResponse): string | undefined {
  return (
    c.PublisherName ||
    c.Collection?.PublisherName ||
    c.Collection?.Publisher?.Name ||
    undefined
  );
}

export function userCollectionTagName(c: UserCollectionResponse): string | undefined {
  return (
    c.TagName ||
    c.Collection?.TagName ||
    c.Collection?.CollectionTag?.Name ||
    c.CollectionTagName ||
    c.Collection?.CollectionTagName ||
    undefined
  );
}

export function userItemDisplayName(i: UserItemResponse): string {
  return i.Nickname || i.Item?.Name || 'Item';
}

export function userItemPrimaryImageUrl(i: UserItemResponse): string | undefined {
  return (
    i.InventoryPrimaryImageUrl ||
    i.InventoryImages?.[0]?.url ||
    i.Item?.ImageUrl ||
    undefined
  );
}

export function userItemImages(i: UserItemResponse): string[] {
  const arr = Array.isArray(i.InventoryImages) ? i.InventoryImages : [];
  return arr.map((e) => String(e?.url || '').trim()).filter(Boolean);
}

export function userItemIsEditable(i: UserItemResponse): boolean {
  return i.Status !== 'Trading';
}

export function userItemIsNew(i: UserItemResponse): boolean {
  return i.Status === 'New';
}

export function userItemIsWishlisted(i: UserItemResponse): boolean {
  return i.Status === 'InWishlist';
}
