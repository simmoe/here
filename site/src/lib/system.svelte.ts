import { collection, onSnapshot, type Unsubscribe } from 'firebase/firestore';
import { getDb } from './firebase/client';

/**
 * The system overview (/work/system): one document per page in here_private_system.
 * Written only by scripts/import-system.mjs from personal-assistant, so the pages are read-only here.
 */
export const SYSTEM = 'here_private_system';

export type SystemSection = { id: string; title: string; body: string };
export type SystemPage = {
	id: string;
	title?: string;
	group?: string;
	order?: number;
	intro?: string;
	source?: string;
	archived?: boolean;
	builtAt?: string;
	machine?: string;
	sections?: SystemSection[];
};

export const GROUPS = ['Overblik', 'Arbejdsgange', 'Undervisningstekst', 'Teknik'];

class SystemPages {
	pages = $state<SystemPage[]>([]);
	ready = $state(false);
	error = $state('');
	#stop: Unsubscribe | null = null;

	listen() {
		if (this.#stop) return;
		this.#stop = onSnapshot(
			collection(getDb(), SYSTEM),
			(snap) => {
				this.pages = snap.docs
					.map((item) => ({ id: item.id, ...item.data() }) as SystemPage)
					.filter((item) => !item.archived)
					.sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
				this.ready = true;
				this.error = '';
			},
			(error) => {
				console.error(error.code, error.message);
				this.ready = true;
				this.error =
					error.code === 'permission-denied'
						? 'Systemsiderne kan ikke læses endnu. Reglerne for here_private_system er ikke lagt ud.'
						: 'Kunne ikke hente systemsiderne.';
			}
		);
	}

	page(id: string) {
		return this.pages.find((item) => item.id === id);
	}

	grouped() {
		return GROUPS.map((group) => ({ group, items: this.pages.filter((p) => p.group === group) })).filter((g) => g.items.length);
	}
}

export const systemPages = new SystemPages();
