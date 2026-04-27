-- Limit Nickname columns to 10 chars across inventory ownership tables.
-- Safe for existing data: truncate overlong values before altering types.

UPDATE "UserCollection"
SET "Nickname" = LEFT("Nickname", 10)
WHERE "Nickname" IS NOT NULL AND LENGTH("Nickname") > 10;

UPDATE "UserItem"
SET "Nickname" = LEFT("Nickname", 10)
WHERE "Nickname" IS NOT NULL AND LENGTH("Nickname") > 10;

UPDATE "UserItemVersion"
SET "Nickname" = LEFT("Nickname", 10)
WHERE "Nickname" IS NOT NULL AND LENGTH("Nickname") > 10;

ALTER TABLE "UserCollection"
	ALTER COLUMN "Nickname" TYPE VARCHAR(10);

ALTER TABLE "UserItem"
	ALTER COLUMN "Nickname" TYPE VARCHAR(10);

ALTER TABLE "UserItemVersion"
	ALTER COLUMN "Nickname" TYPE VARCHAR(10);
