import { collection, onSnapshot, type Unsubscribe } from 'firebase/firestore';
import { getDb } from './firebase/client';

/**
 * One LinkedIn post = one document in here_private_linkedin: an idea, a draft or a published post.
 * Published posts carry a list of stats readings. The writing guidelines live in the document GUIDE_ID.
 */
export const POSTS = 'here_private_linkedin';
export const GUIDE_ID = '_retningslinjer';

export const STATUSES = ['idé', 'kladde', 'publiceret'] as const;
export type PostStatus = (typeof STATUSES)[number];

/** Target length from the guidelines. */
export const WORDS_MIN = 120;
export const WORDS_MAX = 250;

export type Reading = { at: string; views: number; reactions: number; comments: number };
export type Post = {
	id: string;
	status?: PostStatus;
	title?: string;
	tema?: string;
	/** 'eget' = written by Simon, 'delt' = shared from someone else (e.g. an association). */
	afsender?: 'eget' | 'delt';
	text?: string;
	notes?: string;
	url?: string;
	/** ISO date, YYYY-MM-DD. */
	publishedAt?: string;
	stats?: Reading[];
	updatedAt?: { seconds?: number };
	createdAt?: { seconds?: number };
};

class Linkedin {
	posts = $state<Post[]>([]);
	guide = $state('');
	ready = $state(false);
	error = $state('');
	#stop: Unsubscribe | null = null;

	listen() {
		if (this.#stop) return;
		this.#stop = onSnapshot(
			collection(getDb(), POSTS),
			(snap) => {
				const all = snap.docs.map((item) => ({ id: item.id, ...item.data() }) as Post & { body?: string });
				this.guide = all.find((item) => item.id === GUIDE_ID)?.body ?? '';
				this.posts = all.filter((item) => item.id !== GUIDE_ID);
				this.ready = true;
				this.error = '';
			},
			(error) => {
				console.error(error.code, error.message);
				this.ready = true;
				this.error = error.code === 'permission-denied' ? 'Ingen adgang til LinkedIn-opslagene (here_private_linkedin).' : error.message;
				this.#stop = null;
			}
		);
	}

	post(id: string) {
		return this.posts.find((item) => item.id === id);
	}
}

export const linkedin = new Linkedin();

export function latest(post: Post): Reading | undefined {
	const list = post.stats ?? [];
	return list.reduce<Reading | undefined>((best, item) => (!best || item.at > best.at ? item : best), undefined);
}

export function wordCount(text = '') {
	return text.trim() ? text.trim().split(/\s+/).length : 0;
}

export function firstLine(text = '') {
	return text.trim().split('\n')[0]?.trim() ?? '';
}

const months = ['jan.', 'feb.', 'mar.', 'apr.', 'maj', 'jun.', 'jul.', 'aug.', 'sep.', 'okt.', 'nov.', 'dec.'];

/** '2026-12-04' -> '4. dec. 2026'; '2026-12-05T12:17' -> '5. dec. kl. 12.17'. */
export function danishDate(value = '', withYear = true) {
	const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(value);
	if (!match) return value;
	const [, year, month, day, hour, minute] = match;
	const date = `${Number(day)}. ${months[Number(month) - 1]}`;
	if (hour) return `${date} kl. ${hour}.${minute}`;
	return withYear ? `${date} ${year}` : date;
}

export function formatNumber(value: number) {
	return value.toLocaleString('da-DK');
}

/** Local date-time for <input type="datetime-local">, e.g. 2026-12-06T15:04. */
export function nowLocal() {
	const now = new Date();
	now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
	return now.toISOString().slice(0, 16);
}
