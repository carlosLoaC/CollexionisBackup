const TOKEN = process.env.VERCEL_TOKEN;
const TEAM = 'team_3WlAJ1XoATPa7PYAAVVhjycs';
const PROJECT = 'prj_jq76DHwt5d4NX07CqQF4bh3EnIvn';

const URLS = {
  ADS_SERVICE_URL: 'https://collexionis-ads.onrender.com',
  AUTH_SERVICE_URL: 'https://collexionis-auth-o3fg.onrender.com',
  AUTOMATICS_SERVICE_URL: 'https://collexionis-automatics-jckz.onrender.com',
  BILLING_SERVICE_URL: 'https://collexionis-billing.onrender.com',
  CONTENT_SERVICE_URL: 'https://collexionis-content.onrender.com',
  EMAIL_SERVICE_URL: 'https://collexionis-email-w6ly.onrender.com',
  GOVERNANCE_SERVICE_URL: 'https://collexionis-governance-fjwb.onrender.com',
  INVENTORY_SERVICE_URL: 'https://collexionis-inventory-18vp.onrender.com',
  NOTIFICATIONS_SERVICE_URL: 'https://collexionis-notifications-v55k.onrender.com',
  PROFILE_SERVICE_URL: 'https://collexionis-profile-dhor.onrender.com',
  SEARCH_SERVICE_URL: 'https://collexionis-search-nt79.onrender.com',
  SOCIAL_SERVICE_URL: 'https://collexionis-social-xsc9.onrender.com',
  STORAGE_SERVICE_URL: 'https://collexionis-storage-lkdr.onrender.com',
  TRADING_SERVICE_URL: 'https://collexionis-trading-qosb.onrender.com',
  WIKI_SERVICE_URL: 'https://collexionis-wiki-ees7.onrender.com',
};

const list = await fetch(`https://api.vercel.com/v9/projects/${PROJECT}/env?teamId=${TEAM}`, {
  headers: { Authorization: `Bearer ${TOKEN}` },
}).then((r) => r.json());

const byKey = new Map();
for (const e of list.envs) {
  if (e.key.endsWith('_SERVICE_URL')) byKey.set(e.key, e);
}

for (const [key, value] of Object.entries(URLS)) {
  const existing = byKey.get(key);
  if (existing) {
    const r = await fetch(
      `https://api.vercel.com/v9/projects/${PROJECT}/env/${existing.id}?teamId=${TEAM}`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ value, target: existing.target }),
      },
    );
    console.log(`PATCH ${key} ${value} -> ${r.status}`);
  } else {
    const r = await fetch(`https://api.vercel.com/v10/projects/${PROJECT}/env?teamId=${TEAM}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key,
        value,
        type: 'plain',
        target: ['production', 'preview'],
      }),
    });
    console.log(`CREATE ${key} ${value} -> ${r.status}`);
  }
}
