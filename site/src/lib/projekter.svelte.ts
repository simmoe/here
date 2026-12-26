import { collection, onSnapshot, type Unsubscribe } from 'firebase/firestore';
import { getDb } from './firebase/client';
import type { Section } from './vidensbank.svelte';
import type { CardImage } from './ideer.svelte';

/**
 * One project = one document in here_private_projekter. A place for a project to live before it
 * gets a repo or a site of its own; when it moves, `home` holds the link and the page stays as archive.
 * Images live in Storage under the same prefix.
 */
export const PROJECTS = 'here_private_projekter';

export const STATUSES = ['idé', 'i gang', 'flyttet'] as const;
export type ProjectStatus = (typeof STATUSES)[number];

/** A project not touched for this many days is flagged here and in the morning brief. */
export const QUIET_DAYS = 14;

export type Project = {
	id: string;
	title?: string;
	summary?: string;
	status?: ProjectStatus;
	/** Where the project lives now (repo or site), once it has moved. */
	home?: string;
	/** Markdown: people, links, documents. */
	links?: string;
	sections?: Section[];
	/** The standard description, written and edited in Personal Assistant (scripts/projekter.mjs). `summary` follows its purpose. */
	beskrivelse?: { udkast?: number };
	images?: CardImage[];
	createdAt?: { seconds?: number };
	updatedAt?: { seconds?: number };
};

class Projekter {
	list = $state<Project[]>([]);
	ready = $state(false);
	error = $state('');
	#stop: Unsubscribe | null = null;

	listen() {
		if (this.#stop) return;
		this.#stop = onSnapshot(
			collection(getDb(), PROJECTS),
			(snap) => {
				this.list = snap.docs
					.map((item) => ({ id: item.id, ...item.data() }) as Project)
					.sort((a, b) => (b.updatedAt?.seconds ?? 0) - (a.updatedAt?.seconds ?? 0));
				this.ready = true;
				this.error = '';
			},
			(error) => {
				console.error(error.code, error.message);
				this.ready = true;
				this.error =
					error.code === 'permission-denied' ? 'Ingen adgang til projekterne (here_private_projekter).' : error.message;
				this.#stop = null;
			}
		);
	}

	project(id: string) {
		return this.list.find((item) => item.id === id);
	}
}

export const projekter = new Projekter();

/** Whole days since the project was last changed, or null while the server time is pending. */
export function daysQuiet(project: Project, now = Date.now()) {
	const seconds = project.updatedAt?.seconds;
	return seconds ? Math.floor((now - seconds * 1000) / 86_400_000) : null;
}

export function quietLabel(days: number | null) {
	if (days === null) return 'lige nu';
	if (days === 0) return 'i dag';
	if (days === 1) return 'i går';
	return `${days} dage siden`;
}
