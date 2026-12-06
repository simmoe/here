#!/usr/bin/env node
// Save one stats reading per LinkedIn post into Firestore (here_private_linkedin), shown at /work/linkedin.
// Meant for the morning brief: it reads linkedin.com/in/me/recent-activity in Chrome and pipes the numbers here.
//
// Input (stdin or first argument): a JSON array of Simon's own posts, newest first:
//   [{ "url": "https://www.linkedin.com/feed/update/urn:li:activity:7534567898829221889/",
//      "views": 1523, "reactions": 25, "comments": 10,
//      "text": "full post text (only needed for posts not yet in Firestore)",
//      "publishedAt": "2026-12-04" }]
//
// - A post is matched on its activity id (urn:li:activity:<id>) in the stored url.
// - An unknown post is created as 'publiceret' with its text, so new posts show up by themselves.
// - The reading is stamped with the local time to the minute; a second run within the same hour
//   replaces that hour's reading instead of adding another.
// - Dry run by default. --write to write.
//
// Usage (from site/):
//   echo '[...]' | node scripts/linkedin-reading.mjs           # dry run
//   echo '[...]' | node scripts/linkedin-reading.mjs --write

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const BASE = 'https://firestore.googleapis.com/v1/projects/p5-firebase-eebc1/databases/(default)/documents';
const COLLECTION = 'here_private_linkedin';

const args = process.argv.slice(2);
const write = args.includes('--write');
const inline = args.find((arg) => !arg.startsWith('--'));
const input = JSON.parse(inline ?? readFileSync(0, 'utf8'));
if (!Array.isArray(input)) throw new Error('Input skal være en JSON-liste.');

function token(refresh) {
	if (refresh) execFileSync('firebase', ['projects:list', '--json'], { stdio: 'ignore' });
	return JSON.parse(readFileSync(join(homedir(), '.config/configstore/firebase-tools.json'), 'utf8')).tokens?.access_token;
}

async function api(url, init = {}) {
	let t = token(false);
	for (let i = 0; i < 2; i++) {
		const res = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json', ...init.headers, Authorization: `Bearer ${t}` } });
		if (res.status === 401 && i === 0) {
			t = token(true);
			continue;
		}
		return res;
	}
}

const enc = (v) => {
	if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } };
	if (typeof v === 'number') return { integerValue: String(Math.round(v)) };
	if (v && typeof v === 'object') return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } };
	return { stringValue: String(v ?? '') };
};
const dec = (v) => {
	if (!v) return undefined;
	if ('arrayValue' in v) return (v.arrayValue.values ?? []).map(dec);
	if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields ?? {}).map(([k, x]) => [k, dec(x)]));
	if ('integerValue' in v) return Number(v.integerValue);
	if ('doubleValue' in v) return v.doubleValue;
	return v.stringValue ?? v.timestampValue ?? null;
};

const activity = (url = '') => /activity[:%3A]+(\d+)/i.exec(url)?.[1] ?? '';
const local = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString();
const at = local.slice(0, 16);
const hour = local.slice(0, 13);

const list = await (await api(`${BASE}/${COLLECTION}?pageSize=300`)).json();
const posts = (list.documents ?? []).map((doc) => ({
	id: doc.name.split('/').pop(),
	url: dec(doc.fields?.url) ?? '',
	stats: dec(doc.fields?.stats) ?? []
}));

for (const item of input) {
	const id = activity(item.url);
	if (!id) {
		console.log('Springer over (intet activity-id i url):', item.url);
		continue;
	}
	const reading = { at, views: Number(item.views) || 0, reactions: Number(item.reactions) || 0, comments: Number(item.comments) || 0 };
	const post = posts.find((p) => activity(p.url) === id);

	if (post) {
		const stats = [...post.stats.filter((s) => !String(s.at).startsWith(hour)), reading];
		console.log(`${write ? 'Gemmer' : 'Ville gemme'} ${post.id}: ${reading.views} / ${reading.reactions} / ${reading.comments}`);
		if (write) {
			const res = await api(`${BASE}/${COLLECTION}/${post.id}?updateMask.fieldPaths=stats&updateMask.fieldPaths=updatedAt`, {
				method: 'PATCH',
				body: JSON.stringify({ fields: { stats: enc(stats), updatedAt: { timestampValue: new Date().toISOString() } } })
			});
			if (!res.ok) console.error('FEJL', post.id, await res.text());
		}
		continue;
	}

	const text = String(item.text ?? '').trim();
	const title = text.split('\n')[0]?.trim() || 'Opslag ' + id;
	const docId = 'opslag-' + id;
	console.log(`${write ? 'Opretter' : 'Ville oprette'} ${docId}: «${title.slice(0, 60)}»`);
	if (write) {
		const now = { timestampValue: new Date().toISOString() };
		const fields = {
			status: enc('publiceret'),
			title: enc(title),
			tema: enc(''),
			afsender: enc('eget'),
			text: enc(text),
			notes: enc(''),
			url: enc(`https://www.linkedin.com/feed/update/urn:li:activity:${id}/`),
			publishedAt: enc(item.publishedAt ?? ''),
			stats: enc([reading]),
			createdAt: now,
			updatedAt: now
		};
		const res = await api(`${BASE}/${COLLECTION}?documentId=${docId}`, { method: 'POST', body: JSON.stringify({ fields }) });
		if (!res.ok) console.error('FEJL', docId, await res.text());
	}
}
