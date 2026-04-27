const path = require('path');

module.exports = {
  schema: path.join(__dirname, 'shared.prisma'),
  datasource: {
    provider: 'postgresql',
    url: process.env.DATABASE_URL,
  },
};
