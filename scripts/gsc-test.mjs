import { GoogleAuth } from 'google-auth-library';

const auth = new GoogleAuth({
  keyFile: '.secrets/google-search-console.json',
  scopes: [
    'https://www.googleapis.com/auth/webmasters',
    'https://www.googleapis.com/auth/indexing',
  ],
});

const client = await auth.getClient();
const tok = await client.getAccessToken();
console.log('AccessToken acquired:', !!tok.token);

const res = await client.request({
  url: 'https://searchconsole.googleapis.com/webmasters/v3/sites',
});
console.log('--- GSC sites visible to SA ---');
console.log(JSON.stringify(res.data, null, 2));
