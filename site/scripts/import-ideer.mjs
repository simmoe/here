#!/usr/bin/env node
// Seed the first idea cards into Firestore (here_private_ideer) and their images into Storage.
//
// Safety (same guard as import-vidensbank.mjs):
//   - Refuses to write unless the LIVE Firestore and Storage rules carry the owner-only blocks for
//     here_private_ideer (the REST writes below bypass rules, the site's readers do not).
//   - Dry run by default. --write to write. Existing cards are skipped unless --force, so edits
//     made online are not overwritten.
//
// Usage (from site/):
//   node scripts/import-ideer.mjs                 # dry run
//   node scripts/import-ideer.mjs --write
//   node scripts/import-ideer.mjs --write --force fyrtaarnet

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';

const PROJECT = 'p5-firebase-eebc1';
const BUCKET = 'p5-firebase-eebc1.appspot.com';
const COLLECTION = 'here_private_ideer';
const DATA = join(homedir(), 'Documents/github/personal-assistant/data');
const STATIC = new URL('./ideer/', import.meta.url);

const args = process.argv.slice(2);
const write = args.includes('--write');
const force = args.includes('--force');
const picked = args.filter((arg) => !arg.startsWith('--'));

/** «Flowchart Helper» from the old undervisningsideer bank: one section per bold lead (**Idé.** …). */
function flowchartHelper() {
	const source = readFileSync(join(DATA, 'undervisningsideer/status.md'), 'utf8').replace(/\r\n/g, '\n');
	const start = source.search(/^## Flowchart Helper/m);
	if (start < 0) throw new Error('Fandt ikke sektionen Flowchart Helper');
	const rest = source.slice(start).split('\n').slice(1);
	const end = rest.findIndex((line) => /^## /.test(line));
	const lines = end < 0 ? rest : rest.slice(0, end);
	const sections = [];
	for (const line of lines) {
		const lead = /^\*\*(.+?)\.\*\*\s*(.*)$/.exec(line);
		if (lead) sections.push({ title: lead[1].trim(), lines: lead[2] ? [lead[2]] : [] });
		else if (sections.length) sections.at(-1).lines.push(line);
	}
	return {
		id: 'flowchart-helper',
		title: 'Flowchart Helper',
		summary:
			'AI-station i DDU: eleverne tegner flowchartet på papir, får sokratisk feedback fra Claude ved stationen og får det lagt ud på deres M5 uden kabel.',
		order: 1,
		tags: { fag: ['DDU'], teknologi: ['M5', 'MQTT', 'Claude', 'Android'], moduler: '4–6', niveau: '', status: 'planlagt' },
		// The status line lives in the tags now.
		sections: sections
			.filter((section) => section.title !== 'Status')
			.map((section) => ({ title: section.title, body: section.lines.join('\n').replace(/^\n+|\s+$/g, '') })),
		images: []
	};
}

const fyrtaarnet = {
	id: 'fyrtaarnet',
	title: "Fyrtårnet: escape room med tre M5'ere",
	summary:
		"Tre grupper bygger hver én station i et escape room. Stationerne taler kun sammen over MQTT, og kontrakten mellem dem er en systemtegning.",
	order: 2,
	tags: {
		fag: ['DDU'],
		teknologi: ['M5', 'MQTT', 'servo', 'lyssensor', 'LED', 'laserskæring'],
		moduler: '6–8',
		niveau: '',
		status: 'idé'
	},
	sections: [
		{
			title: 'Scenariet',
			body: [
				'Spillerne skal tænde fyret. Tre stationer løses i rækkefølge; hver styres af sin egen M5.',
				'',
				"1. **Kontrolpanel.** Tre hjemmelavede knapper. Trykkes de i rigtig rækkefølge, sender panelet `løst` på `fyr/panel`.",
				'2. **Linsen.** En 360°-servo drejer en linse. Spillerne skal stoppe den i den rigtige vinkel. Vinklen sendes på `fyr/linse/vinkel`.',
				'3. **Fyrlyset.** Lyssensor og LED-strip. Lyset gennem linsen rammer sensoren. Strippen lyser rødt ved forkert vinkel og hvidt, når det er løst; så sendes `løst` på `fyr/løst`.',
				'',
				'Alle tre M5\'ere lytter på `fyr/løst` og spiller finalen.'
			].join('\n')
		},
		{
			title: 'Didaktisk opbygning',
			body: [
				'1. **Storyboard** over spillerens rejse gennem rummet.',
				'2. **Systemtegning med kontrakten:** tre kasser, pile mærket med emne og besked. Tegningen er aftalen mellem grupperne.',
				'3. **Flowchart:** hver gruppe tegner flowchartet for sin M5.',
				'4. **Test alene:** hver gruppe tester sin station ved at sende beskederne fra kontrolpanelet på DDU-sitet (teknikfag-ddu, `/vaerktojer/mqtt` eller `/vaerktojer/k2`) i stedet for at vente på de andre.',
				'5. **Samling og playtest.**',
				'',
				'Fejl spores i tegningerne, ikke i koden: passer beskeden til kontrakten, og passer flowchartet til beskeden?'
			].join('\n')
		}
	],
	images: [
		{ file: 'fyrtaarnet-system.svg', caption: 'Systemtegningen: kontrakten mellem de tre M5\'ere (emne og besked på pilene).' },
		{ file: 'fyrtaarnet-kontrolpanel.svg', caption: 'Flowchart for kontrolpanelet (station 1).' }
	]
};

const CARDS = [flowchartHelper(), fyrtaarnet];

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

async function liveSource(release) {
	const base = 'https://firebaserules.googleapis.com/v1';
	const live = await (await api(`${base}/projects/${PROJECT}/releases/${release}`)).json();
	if (!live.rulesetName) throw new Error('Kunne ikke hente live-regler: ' + JSON.stringify(live));
	const ruleset = await (await api(`${base}/${live.rulesetName}`)).json();
	return (ruleset.source?.files ?? []).map((file) => file.content).join('\n');
}

async function liveRulesProtectCards() {
	const firestore = await liveSource('cloud.firestore');
	const storage = await liveSource(`firebase.storage/${BUCKET}`);
	const fsBlock = new RegExp(`match /${COLLECTION}/\\{\\w+\\}\\s*\\{\\s*allow read, write: if isHereOwner\\(\\);`);
	const stBlock = new RegExp(
		`match /${COLLECTION}/\\{allPaths=\\*\\*\\}\\s*\\{\\s*allow read, delete: if request\\.auth != null\\s*&& request\\.auth\\.token\\.email_verified == true\\s*&& request\\.auth\\.token\\.email == 'simmoe@gmail\\.com';`
	);
	return fsBlock.test(firestore) && stBlock.test(storage);
}

async function uploadImage(cardId, file) {
	const path = `${COLLECTION}/${cardId}/${basename(file)}`;
	const res = await api(`https://firebasestorage.googleapis.com/v0/b/${BUCKET}/o?name=${encodeURIComponent(path)}`, {
		method: 'POST',
		headers: { 'Content-Type': 'image/svg+xml' },
		body: readFileSync(new URL(file, STATIC))
	});
	if (!res.ok) throw new Error(`upload ${path}: ${res.status} ${await res.text()}`);
	return path;
}

const str = (value) => ({ stringValue: value });
const arr = (values) => ({ arrayValue: { values } });
function toFields(card, images) {
	const tags = card.tags;
	return {
		title: str(card.title),
		summary: str(card.summary),
		order: { integerValue: String(card.order) },
		source: str('personal-assistant import'),
		updatedAt: { timestampValue: new Date().toISOString() },
		tags: {
			mapValue: {
				fields: {
					fag: arr(tags.fag.map(str)),
					teknologi: arr(tags.teknologi.map(str)),
					moduler: str(tags.moduler),
					niveau: str(tags.niveau),
					status: str(tags.status)
				}
			}
		},
		sections: arr(
			card.sections.map((section, index) => ({
				mapValue: {
					fields: { id: str('s' + String(index + 1).padStart(2, '0')), title: str(section.title), body: str(section.body) }
				}
			}))
		),
		images: arr(images.map((image) => ({ mapValue: { fields: { path: str(image.path), caption: str(image.caption) } } })))
	};
}

const docUrl = (id) =>
	`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${COLLECTION}/${id}`;

if (write && !(await liveRulesProtectCards())) {
	console.error(`Stop: live-reglerne (Firestore og Storage) har ingen ejer-blok for ${COLLECTION}. Deploy reglerne først.`);
	process.exit(1);
}

for (const card of CARDS) {
	if (picked.length && !picked.includes(card.id)) continue;
	console.log(`${card.id}: «${card.title}», ${card.sections.length} sektioner, ${card.images.length} billeder`);
	for (const section of card.sections) console.log(`  - ${section.title} (${section.body.length} tegn)`);
	if (!write) continue;

	const existing = await api(docUrl(card.id));
	if (existing.ok && !force) {
		console.log('  findes allerede online, springes over (brug --force for at overskrive)');
		continue;
	}
	const images = [];
	for (const image of card.images) images.push({ path: await uploadImage(card.id, image.file), caption: image.caption });
	const res = await api(docUrl(card.id), {
		method: 'PATCH',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ fields: toFields(card, images) })
	});
	if (!res.ok) {
		console.error(`  fejl ${res.status}: ${await res.text()}`);
		process.exit(1);
	}
	console.log('  skrevet');
}
if (!write) console.log('\nTørkørsel. Kør med --write, når reglerne er deployet.');
