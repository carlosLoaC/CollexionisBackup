import { readFileSync } from "node:fs";
import { createSign } from "node:crypto";
import dns from "node:dns";
dns.setDefaultResultOrder("ipv4first");

const sa = JSON.parse(readFileSync(".secrets/google-search-console.json", "utf8"));

async function getToken() {
  const now = Math.floor(Date.now() / 1000);
  const h = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const c = Buffer.from(JSON.stringify({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/webmasters https://www.googleapis.com/auth/indexing",
    aud: "https://oauth2.googleapis.com/token",
    exp: now + 3600, iat: now,
  })).toString("base64url");
  const sig = createSign("RSA-SHA256").update(`${h}.${c}`).sign(sa.private_key, "base64url");
  const r = await fetchRetry("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${h}.${c}.${sig}`,
  });
  return (await r.json()).access_token;
}

async function fetchRetry(url, opts = {}, tries = 5) {
  for (let i = 0; i < tries; i++) {
    try { return await fetch(url, opts); }
    catch (e) { if (i === tries - 1) throw e; await new Promise(r => setTimeout(r, 3000 * (i + 1))); }
  }
}

for (let i = 1; i <= 20; i++) {
  try {
    const t = await getToken();
    const sites = await (await fetchRetry("https://searchconsole.googleapis.com/webmasters/v3/sites", { headers: { Authorization: `Bearer ${t}` } })).json();
    const list = sites.siteEntry || [];
    console.log(`[${i}] sites=${list.length}`, list.length ? JSON.stringify(list) : "");
    if (list.length > 0) process.exit(0);
  } catch (e) { console.log(`[${i}] err: ${e.message}`); }
  await new Promise(r => setTimeout(r, 30000));
}
console.log("Timed out waiting for permission propagation.");
process.exit(1);
