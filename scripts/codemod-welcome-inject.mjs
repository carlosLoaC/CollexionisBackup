#!/usr/bin/env node
/**
 * Injects the 47 generated welcome entries (from .welcome-manifest.json) into
 * mobile/locales/translations.ts inside each locale's existing `welcome: {}` block,
 * AFTER the existing `myCollections` entry. Idempotent: runs only if the tabKey
 * doesn't already exist in the block.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/.welcome-manifest.json'), 'utf8'));
const T_FILE = path.join(ROOT, 'mobile/locales/translations.ts');

const ENTRIES = Object.entries(manifest).filter(([, v]) => !v.alreadyKeyed).sort(([a], [b]) => a.localeCompare(b));

function buildBlock(tabKey, fields, xform) {
	const title = xform(fields.title || '');
	const mission = xform(fields.mission || '');
	const explanation = xform(fields.explanation || '');
	const focusLabel = xform(fields.focusLabel || '');
	const actions = (fields.actions || []).map(xform);
	const actionsObj = actions.map((a, i) => `\t\t\t\t\t${i}: ${JSON.stringify(a)},`).join('\n');
	return [
		`\t\t\t${tabKey}: {`,
		`\t\t\t\ttitle: ${JSON.stringify(title)},`,
		`\t\t\t\tmission: ${JSON.stringify(mission)},`,
		`\t\t\t\texplanation: ${JSON.stringify(explanation)},`,
		`\t\t\t\tactions: {\n${actionsObj}\n\t\t\t\t},`,
		`\t\t\t\tfocusLabel: ${JSON.stringify(focusLabel)},`,
		`\t\t\t},`,
	].join('\n');
}

function injectBlock(src, localeMarker, xform) {
	// find locale position
	const localeIdx = src.indexOf(`\t${localeMarker}: {`);
	if (localeIdx === -1) throw new Error(`locale marker ${localeMarker} not found`);
	// find welcome: { starting from localeIdx
	const welcomeIdx = src.indexOf('welcome: {', localeIdx);
	if (welcomeIdx === -1) throw new Error(`welcome block not found in ${localeMarker}`);
	// find the closing brace of welcome block. Walk braces.
	let depth = 0;
	let i = welcomeIdx + 'welcome: '.length; // at first {
	for (; i < src.length; i++) {
		const ch = src[i];
		if (ch === '{') depth++;
		else if (ch === '}') {
			depth--;
			if (depth === 0) break;
		}
	}
	// i is index of welcome's closing '}'
	const insertPos = i;
	// Only inject entries not already present in this section.
	const section = src.slice(welcomeIdx, i);
	const toInsert = ENTRIES.filter(([tabKey]) => !new RegExp(`\\b${tabKey}:\\s*\\{`).test(section));
	if (toInsert.length === 0) return src;
	const blocks = toInsert.map(([tabKey, fields]) => buildBlock(tabKey, fields, xform)).join('\n');
	return src.slice(0, insertPos) + blocks + '\n\t\t' + src.slice(insertPos);
}

let src = fs.readFileSync(T_FILE, 'utf8');
src = injectBlock(src, 'es', (s) => s);
src = injectBlock(src, 'en', (s) => s ? `[EN] ${s}` : s);
src = injectBlock(src, 'pt', (s) => s ? `[PT] ${s}` : s);
fs.writeFileSync(T_FILE, src, 'utf8');
console.log(`injected ${ENTRIES.length} welcome entries per locale`);
