import { collection, onSnapshot, type Unsubscribe } from 'firebase/firestore';
import { getDb } from './firebase/client';

/** One bank = one document in here_private_vidensbank. Sections live in a list on the document. */
export const BANKS = 'here_private_vidensbank';

export type Section = { id: string; title: string; body: string };
export type Bank = {
	id: string;
	title?: string;
	intro?: string;
	order?: number;
	/** Archived banks stay in Firestore but are not listed (LinkedIn moved to /work/linkedin). */
	archived?: boolean;
	sections?: Section[];
	updatedAt?: { seconds?: number };
};

class Vidensbank {
	banks = $state<Bank[]>([]);
	ready = $state(false);
	error = $state('');
	#stop: Unsubscribe | null = null;

	listen() {
		if (this.#stop) return;
		this.#stop = onSnapshot(
			collection(getDb(), BANKS),
			(snap) => {
				this.banks = snap.docs
					.map((item) => ({ id: item.id, ...item.data() }) as Bank)
					.filter((item) => !item.archived)
					.sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || (a.title ?? '').localeCompare(b.title ?? '', 'da'));
				this.ready = true;
				this.error = '';
			},
			(error) => {
				console.error(error.code, error.message);
				this.ready = true;
				this.error =
					error.code === 'permission-denied'
						? 'Ingen adgang til vidensbanken. Firestore-reglen for here_private_vidensbank er ikke deployet endnu.'
						: error.message;
				this.#stop = null;
			}
		);
	}

	bank(id: string) {
		return this.banks.find((item) => item.id === id);
	}
}

export const vidensbank = new Vidensbank();

export function slugify(value: string) {
	return value
		.toLowerCase()
		.replace(/æ/g, 'ae')
		.replace(/ø/g, 'oe')
		.replace(/å/g, 'aa')
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');
}

export function newSectionId() {
	return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

/** Small, escaping markdown renderer: headings, lists, quotes, paragraphs, bold, italics, code, links. */
export function renderMarkdown(source: string) {
	const lines = source.replace(/\r\n/g, '\n').split('\n');
	const out: string[] = [];
	let list: 'ul' | 'ol' | '' = '';
	let para: string[] = [];

	const flushPara = () => {
		if (para.length) out.push(`<p>${inline(para.join(' '))}</p>`);
		para = [];
	};
	const closeList = () => {
		if (list) out.push(`</${list}>`);
		list = '';
	};

	for (const raw of lines) {
		const line = raw.trimEnd();
		const heading = /^(#{1,6})\s+(.*)$/.exec(line);
		const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
		const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
		const quote = /^>\s?(.*)$/.exec(line);

		if (!line.trim()) {
			flushPara();
			closeList();
		} else if (heading) {
			flushPara();
			closeList();
			const level = Math.min(6, heading[1].length + 1);
			out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
		} else if (bullet || numbered) {
			flushPara();
			const kind = bullet ? 'ul' : 'ol';
			if (list !== kind) {
				closeList();
				out.push(`<${kind}>`);
				list = kind;
			}
			out.push(`<li>${inline((bullet ?? numbered)![1])}</li>`);
		} else if (quote) {
			flushPara();
			closeList();
			out.push(`<blockquote>${inline(quote[1])}</blockquote>`);
		} else if (list && /^\s+\S/.test(raw)) {
			out[out.length - 1] = out[out.length - 1].replace(/<\/li>$/, ' ' + inline(line.trim()) + '</li>');
		} else {
			closeList();
			para.push(line.trim());
		}
	}
	flushPara();
	closeList();
	return out.join('\n');
}

function escapeHtml(value: string) {
	return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function inline(text: string) {
	const links: string[] = [];
	const keep = (html: string) => `\u0000${links.push(html) - 1}\u0000`;
	let value = escapeHtml(text);
	value = value.replace(/`([^`]+)`/g, (_, code) => keep(`<code>${code}</code>`));
	value = value.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) =>
		keep(`<a href="${url}" target="_blank" rel="noopener">${label}</a>`)
	);
	value = value.replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)]/g, (url) =>
		keep(`<a href="${url}" target="_blank" rel="noopener">${url.replace(/^https?:\/\//, '')}</a>`)
	);
	value = value.replace(/\{(#[0-9a-fA-F]{6})\}/g, (_, hex) =>
		keep(`<span aria-hidden="true" style="display:inline-block;width:0.9em;height:0.9em;border-radius:0.25em;background:${hex};vertical-align:-0.1em;margin-right:0.35em"></span>`)
	);
	value = value.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
	value = value.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
	return value.replace(/\u0000(\d+)\u0000/g, (_, index) => links[Number(index)]);
}
