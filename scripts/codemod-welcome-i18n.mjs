#!/usr/bin/env node
/**
 * Internal codemod: convert all mobile/components/welcome/*.welcome.tsx files to use
 * i18n key references (welcome.<tab>.title / mission / explanation / actions.0..2 / focusLabel)
 * instead of hardcoded Spanish strings. Emits a JSON manifest of the original strings
 * (useful to build the translations tree).
 *
 * Run once from repo root: node scripts/codemod-welcome-i18n.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DIR = path.join(ROOT, 'mobile/components/welcome');
const MANIFEST_OUT = path.join(ROOT, 'scripts/.welcome-manifest.json');

const IGNORE = new Set(['TabWelcome.tsx', 'WelcomeCard.tsx', 'welcome.types.ts']);

const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.tsx') && !IGNORE.has(f));

const manifest = {};

function lowerFirst(s) { return s ? s[0].toLowerCase() + s.slice(1) : s; }

function extractField(src, field) {
	// matches: field: 'value' or field: "value" (non-greedy, supports escaped quotes)
	const rx = new RegExp(`${field}:\\s*['"]((?:\\\\.|[^'"\\\\])*)['"]`, 's');
	const m = src.match(rx);
	return m ? m[1] : null;
}

function extractActions(src) {
	const rx = /actions:\s*\[([\s\S]*?)\]/;
	const m = src.match(rx);
	if (!m) return [];
	const body = m[1];
	const items = [];
	const itemRx = /['"]((?:\\.|[^'"\\])*)['"]/g;
	let mm;
	while ((mm = itemRx.exec(body))) items.push(mm[1]);
	return items;
}

for (const file of files) {
	const full = path.join(DIR, file);
	let src = fs.readFileSync(full, 'utf8');

	const tabMatch = src.match(/tab:\s*['"]([A-Za-z0-9_]+)['"]/);
	if (!tabMatch) { console.warn(`skip ${file}: no tab field`); continue; }
	const tab = tabMatch[1];
	const tabKey = lowerFirst(tab);

	const title = extractField(src, 'title');
	const mission = extractField(src, 'mission');
	const explanation = extractField(src, 'explanation');
	const focusLabel = extractField(src, 'focusLabel');
	const actions = extractActions(src);

	// Skip if already i18n-keyed (title starts with 'welcome.')
	if (title && title.startsWith('welcome.')) {
		manifest[tabKey] = { alreadyKeyed: true };
		continue;
	}

	manifest[tabKey] = { title, mission, explanation, actions, focusLabel };

	// Rewrite source: replace each literal with its key reference.
	function replaceField(field, keySuffix) {
		const rx = new RegExp(`(${field}:\\s*)['"](?:\\\\.|[^'"\\\\])*['"]`, 's');
		src = src.replace(rx, `$1'welcome.${tabKey}.${keySuffix}'`);
	}
	if (title !== null) replaceField('title', 'title');
	if (mission !== null) replaceField('mission', 'mission');
	if (explanation !== null) replaceField('explanation', 'explanation');
	if (focusLabel !== null) replaceField('focusLabel', 'focusLabel');

	// Actions array: replace entire block with key references.
	if (actions.length > 0) {
		const keyed = actions.map((_, i) => `\t\t'welcome.${tabKey}.actions.${i}'`).join(',\n');
		src = src.replace(/actions:\s*\[([\s\S]*?)\]/, `actions: [\n${keyed},\n\t]`);
	}

	fs.writeFileSync(full, src, 'utf8');
}

fs.writeFileSync(MANIFEST_OUT, JSON.stringify(manifest, null, 2));
console.log(`Wrote ${Object.keys(manifest).length} entries to ${MANIFEST_OUT}`);
console.log(`Files processed: ${files.length}`);
