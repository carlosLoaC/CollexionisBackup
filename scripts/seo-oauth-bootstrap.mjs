import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { URL } from "node:url";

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

const clientId = process.env.ID_CLIENTE;
const clientSecret = process.env.AUTHCODE_SECRET;

if (!clientId || !clientSecret) {
  console.error("Missing ID_CLIENTE or AUTHCODE_SECRET in environment/.env");
  process.exit(1);
}

const scope = [
  "https://www.googleapis.com/auth/webmasters",
  "https://www.googleapis.com/auth/indexing",
].join(" ");

const state = randomBytes(16).toString("hex");
const port = 53682;
const redirectUri = `http://127.0.0.1:${port}/callback`;

const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
authUrl.searchParams.set("client_id", clientId);
authUrl.searchParams.set("redirect_uri", redirectUri);
authUrl.searchParams.set("response_type", "code");
authUrl.searchParams.set("scope", scope);
authUrl.searchParams.set("access_type", "offline");
authUrl.searchParams.set("prompt", "consent");
authUrl.searchParams.set("state", state);
authUrl.searchParams.set("include_granted_scopes", "true");

console.log("Open this URL and sign in with the Search Console owner account:");
console.log(authUrl.toString());
console.log("Waiting for OAuth callback on", redirectUri);

const server = createServer(async (req, res) => {
  try {
    const u = new URL(req.url || "/", redirectUri);
    if (u.pathname !== "/callback") {
      res.statusCode = 404;
      res.end("Not found");
      return;
    }

    const gotState = u.searchParams.get("state");
    const code = u.searchParams.get("code");
    const err = u.searchParams.get("error");

    if (err) {
      res.statusCode = 400;
      res.end(`OAuth error: ${err}`);
      console.error("OAuth error:", err);
      server.close(() => process.exit(1));
      return;
    }

    if (!code || gotState !== state) {
      res.statusCode = 400;
      res.end("Invalid OAuth response");
      console.error("Invalid OAuth response (state/code mismatch)");
      server.close(() => process.exit(1));
      return;
    }

    const tokenResp = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
      }).toString(),
    });

    const tokenJson = await tokenResp.json();

    if (!tokenResp.ok || !tokenJson.refresh_token) {
      res.statusCode = 500;
      res.end("Failed to exchange OAuth code. Check terminal logs.");
      console.error("Token exchange failed:", JSON.stringify(tokenJson, null, 2));
      server.close(() => process.exit(1));
      return;
    }

    res.statusCode = 200;
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end("<h3>OAuth completed.</h3><p>Return to terminal.</p>");

    console.log("GOOGLE_REFRESH_TOKEN=" + tokenJson.refresh_token);
    console.log("Add that line to .env and re-run: node scripts/seo-poll-sites.mjs");
    server.close(() => process.exit(0));
  } catch (e) {
    res.statusCode = 500;
    res.end("Internal error");
    console.error(e.message);
    server.close(() => process.exit(1));
  }
});

server.listen(port, "127.0.0.1");
