import { PrismaClient } from '@collexionis/lib/prisma-client';

const prisma = new PrismaClient();

async function checkDB() {
  try {
    console.log('\n=== CHECKING MARKETPLACE DATA ===\n');
    
    // Total items for sale
    const items = await prisma.$queryRaw`
      SELECT 
        COUNT(*) as total_items,
        COUNT(DISTINCT "UserId") as unique_sellers
      FROM "UserItem"
      WHERE "Status" IN ('ForSale', 'ForTrade', 'ForAuction')
    `;
    
    console.log('📊 UserItems for sale/trade/auction:');
    console.log(JSON.stringify(items, null, 2));

    // Items by user
    const itemsByUser = await prisma.$queryRaw`
      SELECT 
        "UserId",
        COUNT(*) as count
      FROM "UserItem"
      WHERE "Status" IN ('ForSale', 'ForTrade', 'ForAuction')
      GROUP BY "UserId"
      ORDER BY count DESC
      LIMIT 10
    `;
    
    console.log('\n📊 Items by user (top 10):');
    console.log(JSON.stringify(itemsByUser, null, 2));

    const userId = '2bfeb409-d6ec-45fd-bbde-52e260352f0b';
    
    // Items that should show
    const shouldShow = await prisma.$queryRaw`
      SELECT 
        COUNT(*) as items_should_show
      FROM "UserItem"
      WHERE "Status" IN ('ForSale', 'ForTrade', 'ForAuction')
      AND "UserId" != ${userId}
    `;
    
    console.log(`\n🎯 Items that SHOULD show (not from user):`);
    console.log(JSON.stringify(shouldShow, null, 2));

  } catch (err) {
    console.error('Error:', err);
  } finally {
    await prisma.$disconnect();
  }
}

checkDB();
