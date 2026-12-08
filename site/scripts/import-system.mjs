#!/usr/bin/env node
// Builds the system overview with personal-assistant/infra/scripts/system-build.mjs and writes it to
// Firestore (here_private_system, one document per page). The pages are generated: every run overwrites
// them, and pages that are no longer built are marked archived (never deleted).
//
// Safety: refuses to write unless the LIVE Firestore rules have the owner-only block for
// here_private_system (the REST write bypasses rules, the readers do not). Dry run by default.
//
// Usage (from site/): node scripts/import-system.mjs [--write]   or   npm run system

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const PROJECT = 'p5-firebase-eebc1';
const COLLECTION = 'here_private_system';
const BUILD = join(homedir(), 'Documents/github/personal-assistant/infra/scripts/system-build.mjs');
const write = process.argv.includes('--write');

function token(refresh) {
	if (refresh) execFileSync('firebase', ['projects:list', '--json'], { stdio: 'ignore' });
	return JSON.parse(readFileSync(join(homedir(), '.config/configstore/firebase-tools.json'), 'utf8')).tokens?.access_token;
}

async function api(url, init = {}) {
	let t = token(false);
	for (let i = 0; i < 2; i++) {
		const res = await fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${t}` } });
		if (res.status === 401 && i === 0) {
			t = token(true);
			continue;
		}
		return res;
	}
}

async function liveRulesProtect() {
	const base = 'https://firebaserules.googleapis.com/v1';
	const release = await (await api(`${base}/projects/${PROJECT}/releases/cloud.firestore`)).json();
	if (!release.rulesetName) throw new Error('Kunne ikke hente live-regler: ' + JSON.stringify(release));
	const ruleset = await (await api(`${base}/${release.rulesetName}`)).json();
	const source = (ruleset.source?.files ?? []).map((file) => file.content).join('\n');
	return new RegExp(`match /${COLLECTION}/\\{\\w+\\}\\s*\\{\\s*allow read, write: if isHereOwner\\(\\);`).test(source);
}

const str = (value) => ({ stringValue: String(value ?? '') });
const fields = (p, meta) => ({
	title: str(p.title),
	group: str(p.group),
	order: { integerValue: String(p.order) },
	intro: str(p.intro),
	source: str(p.source),
	archived: { booleanValue: false },
	builtAt: str(meta.builtAt),
	machine: str(meta.machine),
	updatedAt: { timestampValue: new Date().toISOString() },
	sections: { arrayValue: { values: p.sections.map((s) => ({ mapValue: { fields: { id: str(s.id), title: str(s.title), body: str(s.body) } } })) } }
});
const docs = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${COLLECTION}`;

const built = JSON.parse(execFileSync('node', [BUILD], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }));
for (const p of built.pages) console.log(`${p.id.padEnd(16)} ${p.group.padEnd(20)} ${p.sections.length} afsnit`);

if (!write) {
	console.log('\nTørkørsel. Brug --write for at skrive.');
	process.exit(0);
}
if (!(await liveRulesProtect())) {
	console.error(`Stop: live-reglerne har ingen ejer-blok for ${COLLECTION}. Deploy reglerne først (personal-assistant/infra/firebase-rules).`);
	process.exit(1);
}
for (const p of built.pages) {
	const res = await api(`${docs}/${p.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: fields(p, built) }) });
	if (!res.ok) throw new Error(`${p.id}: ${res.status} ${await res.text()}`);
}
const existing = (await (await api(`${docs}?pageSize=300&mask.fieldPaths=archived`)).json()).documents ?? [];
const ids = new Set(built.pages.map((p) => p.id));
for (const d of existing) {
	const id = d.name.split('/').pop();
	if (ids.has(id)) continue;
	await api(`${docs}/${id}?updateMask.fieldPaths=archived`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { archived: { booleanValue: true } } }) });
	console.log(`arkiveret: ${id}`);
}
console.log(`\nSkrev ${built.pages.length} sider til ${COLLECTION}.`);
