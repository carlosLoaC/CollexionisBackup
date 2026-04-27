#!/usr/bin/env node
/**
 * Production smoke test.
 * Pings all Render service /health endpoints and runs a minimal auth contract
 * check to validate end-to-end reachability before closed beta promotion.
 *
 * Usage:
 *   node scripts/prod-smoke.mjs
 *   node scripts/prod-smoke.mjs --verbose
 *
 * Exit codes:
 *   0 — all services healthy and auth contract honoured
 *   1 — one or more checks failed
 */

const SERVICES = [
	['ads', 'https://collexionis-ads.onrender.com'],
	['auth', 'https://collexionis-auth-o3fg.onrender.com'],
	['billing', 'https://collexionis-billing.onrender.com'],
	['storage', 'https://collexionis-storage-lkdr.onrender.com'],
	['profile', 'https://collexionis-profile-dhor.onrender.com'],
	['wiki', 'https://collexionis-wiki-ees7.onrender.com'],
	['governance', 'https://collexionis-governance-fjwb.onrender.com'],
	['search', 'https://collexionis-search-nt79.onrender.com'],
	['inventory', 'https://collexionis-inventory-18vp.onrender.com'],
	['trading', 'https://collexionis-trading-qosb.onrender.com'],
	['social', 'https://collexionis-social-xsc9.onrender.com'],
	['notifications', 'https://collexionis-notifications-v55k.onrender.com'],
	['content', 'https://collexionis-content.onrender.com'],
	['automatics', 'https://collexionis-automatics-jckz.onrender.com'],
];

const HEALTH_TIMEOUT_MS = 90_000;
const AUTH_URL = SERVICES.find(([n]) => n === 'auth')?.[1];
const verbose = process.argv.includes('--verbose');

function fmtMs(ms) {
	if (ms < 1000) return `${ms}ms`;
	return `${(ms / 1000).toFixed(1)}s`;
}

async function ping(name, url) {
	const ctrl = new AbortController();
	const to = setTimeout(() => ctrl.abort(), HEALTH_TIMEOUT_MS);
	const started = Date.now();
	try {
		const res = await fetch(`${url}/health`, { signal: ctrl.signal });
		const elapsed = Date.now() - started;
		const ok = res.status >= 200 && res.status < 300;
		return { name, url, status: res.status, elapsed, ok };
	} catch (err) {
		const elapsed = Date.now() - started;
		return { name, url, status: 0, elapsed, ok: false, error: err?.message || String(err) };
	} finally {
		clearTimeout(to);
	}
}

async function authContract() {
	if (!AUTH_URL) return { ok: false, reason: 'auth URL missing' };
	const email = `smoke+${Date.now()}@collexionis.dev`;
	try {
		const res = await fetch(`${AUTH_URL}/auth/login`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ email, password: 'invalid-password-0000' }),
			signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
		});
		const ok = res.status === 401 || res.status === 400 || res.status === 404;
		return { ok, status: res.status };
	} catch (err) {
		return { ok: false, status: 0, reason: err?.message || String(err) };
	}
}

(async () => {
	console.log(`\n# Collexionis prod smoke — ${new Date().toISOString()}\n`);

	const pings = await Promise.all(SERVICES.map(([n, u]) => ping(n, u)));
	let failed = 0;
	for (const r of pings) {
		const tag = r.ok ? 'OK ' : 'FAIL';
		const extra = r.ok ? '' : `  ${r.error || `HTTP ${r.status}`}`;
		console.log(`  [${tag}] ${r.name.padEnd(15)} ${String(r.status).padStart(3)}  ${fmtMs(r.elapsed).padStart(7)}  ${r.url}${extra}`);
		if (!r.ok) failed += 1;
		if (verbose && !r.ok) console.log(`         error: ${r.error}`);
	}

	const auth = await authContract();
	const authTag = auth.ok ? 'OK ' : 'FAIL';
	console.log(`\n  [${authTag}] auth contract   HTTP ${auth.status}  (expected 401/400/404 for invalid creds)`);
	if (!auth.ok) failed += 1;

	console.log(`\n# Summary: ${pings.length + 1 - failed}/${pings.length + 1} checks passed`);
	process.exit(failed === 0 ? 0 : 1);
})();
