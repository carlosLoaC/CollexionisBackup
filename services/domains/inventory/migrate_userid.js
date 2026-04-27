const { PrismaClient } = require('@prisma/client');

const OLD_USER_ID = '2bfeb409-d6ec-45fd-bbde-52e260352f0b';
const NEW_USER_ID = '18354ddd-6073-4f41-a633-619e6dd007fc';

async function migrate() {
  const prisma = new PrismaClient();
  
  try {
    console.log(`🔄 Starting migration from ${OLD_USER_ID} to ${NEW_USER_ID}...`);
    
    // Update UserCollection
    const collResult = await prisma.userCollection.updateMany({
      where: { UserId: OLD_USER_ID },
      data: { UserId: NEW_USER_ID }
    });
    console.log(`✅ Updated ${collResult.count} UserCollection records`);
    
    // Update UserItem
    const itemResult = await prisma.userItem.updateMany({
      where: { UserId: OLD_USER_ID },
      data: { UserId: NEW_USER_ID }
    });
    console.log(`✅ Updated ${itemResult.count} UserItem records`);
    
    // Update UserItemVersion
    const versionResult = await prisma.userItemVersion.updateMany({
      where: { UserId: OLD_USER_ID },
      data: { UserId: NEW_USER_ID }
    });
    console.log(`✅ Updated ${versionResult.count} UserItemVersion records`);
    
    // Verify
    const verifyCollCount = await prisma.userCollection.count({ where: { UserId: NEW_USER_ID } });
    const verifyItemCount = await prisma.userItem.count({ where: { UserId: NEW_USER_ID } });
    const verifyVersionCount = await prisma.userItemVersion.count({ where: { UserId: NEW_USER_ID } });
    
    console.log(`\n📊 After migration:`);
    console.log(`   UserCollection: ${verifyCollCount} records`);
    console.log(`   UserItem: ${verifyItemCount} records`);
    console.log(`   UserItemVersion: ${verifyVersionCount} records`);
    
    console.log(`\n✨ Migration completed successfully!`);
    process.exit(0);
    
  } catch (err) {
    console.error('❌ Migration failed:', err.message);
    if (err.stack) console.error(err.stack);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

migrate();
