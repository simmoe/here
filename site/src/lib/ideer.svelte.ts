import { collection, onSnapshot, type Unsubscribe } from 'firebase/firestore';
import { getDownloadURL, getStorage, ref } from 'firebase/storage';
import { getDb, getFirebaseApp } from './firebase/client';
import type { Section } from './vidensbank.svelte';

/** One idea card = one document in here_private_ideer. Images live in Storage under the same prefix. */
export const CARDS = 'here_private_ideer';

export const STATUSES = ['idé', 'planlagt', 'afprøvet'] as const;
export type Status = (typeof STATUSES)[number];

export type Tags = {
	fag?: string[];
	teknologi?: string[];
	moduler?: string;
	niveau?: string;
	status?: Status;
};
export type CardImage = { path: string; caption?: string };
export type Card = {
	id: string;
	title?: string;
	summary?: string;
	sections?: Section[];
	tags?: Tags;
	images?: CardImage[];
	order?: number;
	updatedAt?: { seconds?: number };
};

class Ideer {
	cards = $state<Card[]>([]);
	ready = $state(false);
	error = $state('');
	#stop: Unsubscribe | null = null;

	listen() {
		if (this.#stop) return;
		this.#stop = onSnapshot(
			collection(getDb(), CARDS),
			(snap) => {
				this.cards = snap.docs
					.map((item) => ({ id: item.id, ...item.data() }) as Card)
					.sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || (a.title ?? '').localeCompare(b.title ?? '', 'da'));
				this.ready = true;
				this.error = '';
			},
			(error) => {
				console.error(error.code, error.message);
				this.ready = true;
				this.error =
					error.code === 'permission-denied' ? 'Ingen adgang til idékortene (here_private_ideer).' : error.message;
				this.#stop = null;
			}
		);
	}

	card(id: string) {
		return this.cards.find((item) => item.id === id);
	}
}

export const ideer = new Ideer();

export function cardStorage() {
	return getStorage(getFirebaseApp());
}

/** Download URLs, cached per Storage path for the session. */
const urls = new Map<string, Promise<string>>();
export function imageUrl(path: string) {
	let url = urls.get(path);
	if (!url) {
		url = getDownloadURL(ref(cardStorage(), path));
		url.catch(() => urls.delete(path));
		urls.set(path, url);
	}
	return url;
}

/** Raster photos from the phone are scaled down before upload; SVG and GIF go up untouched. */
export async function prepareImage(file: File): Promise<Blob> {
	if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 1.5 * 1024 * 1024) return file;
	const bitmap = await createImageBitmap(file);
	const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
	const canvas = document.createElement('canvas');
	canvas.width = Math.round(bitmap.width * scale);
	canvas.height = Math.round(bitmap.height * scale);
	canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
	bitmap.close();
	const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
	return blob ?? file;
}
