#!/usr/bin/env node
// Import knowledge banks from personal-assistant/data/<bank>/status.md into Firestore
// (here_private_vidensbank/<bank>). One document per bank: # heading -> title, text before
// the first ## -> intro, each ## -> one section (### and deeper stay inside the section body).
//
// Safety:
//   - Only the banks in ALLOWED can be imported. Confidential status files never go online.
//   - Refuses to write unless the LIVE Firestore rules contain the owner-only block for
//     here_private_vidensbank (the REST write below bypasses rules, the readers do not).
//   - Dry run by default. --write to write. Existing documents are skipped unless --force,
//     so edits made online are not overwritten.
//
// Usage (from site/):
//   node scripts/import-vidensbank.mjs                      # dry run, both banks
//   node scripts/import-vidensbank.mjs --write              # write new banks
//   node scripts/import-vidensbank.mjs --write --force linkedin

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const PROJECT = 'p5-firebase-eebc1';
const COLLECTION = 'here_private_vidensbank';
const DATA = join(homedir(), 'Documents/github/personal-assistant/data');
const ALLOWED = {
	'skolen-efter-ai': { order: 1 },
	linkedin: { order: 2 }
};
// Teaching ideas are idea cards now (here_private_ideer, scripts/import-ideer.mjs), not a bank.

const args = process.argv.slice(2);
const write = args.includes('--write');
const force = args.includes('--force');
const picked = args.filter((arg) => !arg.startsWith('--'));
const banks = picked.length ? picked : Object.keys(ALLOWED);

for (const bank of banks) {
	if (!ALLOWED[bank]) {
		console.error(`Afvist: «${bank}» er ikke på listen over banker, der må online (${Object.keys(ALLOWED).join(', ')}).`);
		process.exit(1);
	}
}

function token(refresh) {
	if (refresh) execFileSync('firebase', ['projects:list', '--json'], { stdio: 'ignore' });
	return JSON.parse(readFileSync(join(homedir(), '.config/configstore/firebase-tools.json'), 'utf8')).tokens
		?.access_token;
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

async function liveRulesProtectBanks() {
	const base = 'https://firebaserules.googleapis.com/v1';
	const release = await (await api(`${base}/projects/${PROJECT}/releases/cloud.firestore`)).json();
	if (!release.rulesetName) throw new Error('Kunne ikke hente live-regler: ' + JSON.stringify(release));
	const ruleset = await (await api(`${base}/${release.rulesetName}`)).json();
	const source = (ruleset.source?.files ?? []).map((file) => file.content).join('\n');
	const block = new RegExp(`match /${COLLECTION}/\\{\\w+\\}\\s*\\{\\s*allow read, write: if isHereOwner\\(\\);`);
	return block.test(source);
}

export function parseBank(markdown) {
	const lines = markdown.replace(/\r\n/g, '\n').split('\n');
	let title = '';
	const intro = [];
	const sections = [];
	for (const line of lines) {
		const h1 = /^#\s+(.*)$/.exec(line);
		const h2 = /^##\s+(.*)$/.exec(line);
		if (h1 && !title && !sections.length) title = h1[1].trim();
		else if (h2) sections.push({ title: h2[1].trim(), lines: [] });
		else if (sections.length) sections.at(-1).lines.push(line);
		else intro.push(line);
	}
	const clean = (rows) => rows.join('\n').replace(/^\n+|\s+$/g, '');
	return {
		title,
		intro: clean(intro),
		sections: sections.map((section, index) => ({
			id: 's' + String(index + 1).padStart(2, '0'),
			title: section.title,
			body: clean(section.lines)
		}))
	};
}

const str = (value) => ({ stringValue: value });
function toFields(bank, order) {
	return {
		title: str(bank.title),
		intro: str(bank.intro),
		order: { integerValue: String(order) },
		source: str('personal-assistant import'),
		updatedAt: { timestampValue: new Date().toISOString() },
		sections: {
			arrayValue: {
				values: bank.sections.map((section) => ({
					mapValue: { fields: { id: str(section.id), title: str(section.title), body: str(section.body) } }
				}))
			}
		}
	};
}

const docUrl = (id) =>
	`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${COLLECTION}/${id}`;

if (write && !(await liveRulesProtectBanks())) {
	console.error(`Stop: live-reglerne har ingen ejer-blok for ${COLLECTION}. Deploy reglerne først (personal-assistant/infra/firebase-rules).`);
	process.exit(1);
}

for (const id of banks) {
	const bank = parseBank(readFileSync(join(DATA, id, 'status.md'), 'utf8'));
	const chars = bank.sections.reduce((sum, section) => sum + section.body.length, bank.intro.length);
	console.log(`${id}: «${bank.title}», ${bank.sections.length} sektioner, ${chars} tegn`);
	for (const section of bank.sections) console.log(`  - ${section.title}`);
	if (!write) continue;

	const existing = await api(docUrl(id));
	if (existing.ok && !force) {
		console.log(`  findes allerede online, springes over (brug --force for at overskrive)`);
		continue;
	}
	const res = await api(docUrl(id), {
		method: 'PATCH',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ fields: toFields(bank, ALLOWED[id].order) })
	});
	if (!res.ok) {
		console.error(`  fejl ${res.status}: ${await res.text()}`);
		process.exit(1);
	}
	console.log('  skrevet');
}
if (!write) console.log('\nTørkørsel. Kør med --write, når reglerne er deployet.');
