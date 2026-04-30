import { existsSync, readFileSync } from "node:fs";
import { createSign } from "node:crypto";
import dns from "node:dns";
dns.setDefaultResultOrder("ipv4first");

function loadDotEnv() {
  if (!existsSync(".env")) return;
  const src = readFileSync(".env", "utf8");
  for (const line of src.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i < 1) continue;
    const k = t.slice(0, i).trim();
    const v = t.slice(i + 1).trim();
    if (process.env[k] === undefined) process.env[k] = v;
  }
}

loadDotEnv();

const oauthClientId = process.env.ID_CLIENTE;
const oauthClientSecret = process.env.AUTHCODE_SECRET;
const oauthRefreshToken = process.env.GOOGLE_REFRESH_TOKEN;
const sa = existsSync(".secrets/google-search-console.json")
  ? JSON.parse(readFileSync(".secrets/google-search-console.json", "utf8"))
  : null;

async function getTokenByOAuthRefresh() {
  const body = new URLSearchParams({
    client_id: oauthClientId,
    client_secret: oauthClientSecret,
    refresh_token: oauthRefreshToken,
    grant_type: "refresh_token",
  });
  const r = await fetchRetry("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  const j = await r.json();
  if (!r.ok || !j.access_token) throw new Error(j.error_description || j.error || "OAuth refresh failed");
  return j.access_token;
}

async function getTokenByServiceAccount() {
  if (!sa) throw new Error("Missing .secrets/google-search-console.json");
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

async function getToken() {
  if (oauthClientId && oauthClientSecret && oauthRefreshToken) {
    return getTokenByOAuthRefresh();
  }
  return getTokenByServiceAccount();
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
