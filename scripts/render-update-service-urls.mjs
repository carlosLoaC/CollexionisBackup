const KEY = process.env.RENDER_API_KEY;
const STALE_RE = /collexionis-(auth|email|storage|profile|wiki|governance|search|inventory|trading|social|notifications|automatics)(-(jkm5|diej|b6no|7mqi|1tgl|bdt7|bwo2|onl2|tvg1|hapk|phdo|r60a))?\.onrender\.com/g;
const CANON = {
  auth: 'https://collexionis-auth-o3fg.onrender.com',
  email: 'https://collexionis-email-w6ly.onrender.com',
  storage: 'https://collexionis-storage-lkdr.onrender.com',
  profile: 'https://collexionis-profile-dhor.onrender.com',
  wiki: 'https://collexionis-wiki-ees7.onrender.com',
  governance: 'https://collexionis-governance-fjwb.onrender.com',
  search: 'https://collexionis-search-nt79.onrender.com',
  inventory: 'https://collexionis-inventory-18vp.onrender.com',
  trading: 'https://collexionis-trading-qosb.onrender.com',
  social: 'https://collexionis-social-xsc9.onrender.com',
  notifications: 'https://collexionis-notifications-v55k.onrender.com',
  automatics: 'https://collexionis-automatics-jckz.onrender.com',
  ads: 'https://collexionis-ads.onrender.com',
  billing: 'https://collexionis-billing.onrender.com',
  content: 'https://collexionis-content.onrender.com',
};

function rewrite(value) {
  return value.replace(STALE_RE, (_m, name) => {
    const canon = CANON[name];
    if (!canon) return _m;
    return canon.replace(/^https?:\/\//, '');
  });
}

async function api(path, opts = {}) {
  const r = await fetch(`https://api.render.com/v1${path}`, {
    ...opts,
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  const text = await r.text();
  let body;
  try { body = JSON.parse(text); } catch { body = text; }
  return { status: r.status, body };
}

const services = (await api('/services?limit=50')).body
  .map((x) => x.service)
  .filter((s) => s && s.name.startsWith('collexionis-'));

const dryRun = process.argv.includes('--dry-run');
const summary = [];

for (const sv of services) {
  const envRes = await api(`/services/${sv.id}/env-vars?limit=100`);
  const list = Array.isArray(envRes.body) ? envRes.body : envRes.body?.envVars || [];
  const items = list.map((e) => e.envVar || e).filter((e) => e && e.key);
  const updates = [];
  for (const e of items) {
    const v = e.value ?? '';
    if (!v) continue;
    const next = rewrite(v);
    if (next !== v) updates.push({ key: e.key, before: v, after: next });
  }
  if (updates.length) {
    summary.push({ service: sv.name, count: updates.length });
    console.log(`\n=== ${sv.name} (${updates.length} stale) ===`);
    for (const u of updates) {
      console.log(`  ${u.key}`);
      console.log(`    -> ${u.after}`);
    }
    if (!dryRun) {
      // PUT bulk replace
      const newList = items.map((e) => ({ key: e.key, value: rewrite(e.value ?? '') }));
      const put = await api(`/services/${sv.id}/env-vars`, {
        method: 'PUT',
        body: JSON.stringify(newList),
      });
      console.log(`  PUT -> ${put.status}`);
    }
  }
}

console.log('\nSUMMARY', JSON.stringify(summary, null, 2));
