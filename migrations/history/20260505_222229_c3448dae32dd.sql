-- Cambia FK Cascade -> Restrict en catálogo→user-inventory
-- Protege datos de usuario: admin no puede borrar Collection/Item/ItemVersion con instancias propiedad de usuarios.

ALTER TABLE "UserCollection" DROP CONSTRAINT IF EXISTS "UserCollection_CollectionId_fkey";
ALTER TABLE "UserCollection"
  ADD CONSTRAINT "UserCollection_CollectionId_fkey"
  FOREIGN KEY ("CollectionId") REFERENCES "Collection"("id")
  ON UPDATE CASCADE ON DELETE RESTRICT;

ALTER TABLE "UserItem" DROP CONSTRAINT IF EXISTS "UserItem_ItemId_fkey";
ALTER TABLE "UserItem"
  ADD CONSTRAINT "UserItem_ItemId_fkey"
  FOREIGN KEY ("ItemId") REFERENCES "Item"("id")
  ON UPDATE CASCADE ON DELETE RESTRICT;

ALTER TABLE "UserItemVersion" DROP CONSTRAINT IF EXISTS "UserItemVersion_ItemVersionId_fkey";
ALTER TABLE "UserItemVersion"
  ADD CONSTRAINT "UserItemVersion_ItemVersionId_fkey"
  FOREIGN KEY ("ItemVersionId") REFERENCES "ItemVersion"("id")
  ON UPDATE CASCADE ON DELETE RESTRICT;
