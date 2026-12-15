import { collection, onSnapshot, type Unsubscribe } from 'firebase/firestore';
import { getDb } from './firebase/client';

/**
 * Simon's own training programme, training, food and lab results, written by
 * personal-assistant/scripts/sundhed.mjs with the admin key. Owner read only; no client writes.
 */
export const SUNDHED = 'here_private_sundhed';

export type ProgramPunkt = {
	id: string;
	navn: string;
	hyppighed: 'dagligt' | 'ugentlig' | 'hver2';
	minutter?: number;
	gange?: number;
	start?: string;
	saet?: number;
	gentagelser?: number;
	paamind?: boolean;
};
export type LogPost = { id: string; art: 'traening' | 'kost'; dato: string; aktivitet: string; note?: string; antal?: number };
export type Prove = { id: string; art: 'prove'; dato: string; analyse: string; vaerdi: number | string; enhed?: string; lav?: number; hoj?: number };

class Sundhed {
	program = $state<ProgramPunkt[]>([]);
	log = $state<LogPost[]>([]);
	prover = $state<Prove[]>([]);
	ready = $state(false);
	error = $state('');
	#stop: Unsubscribe | null = null;

	listen() {
		if (this.#stop) return;
		this.#stop = onSnapshot(
			collection(getDb(), SUNDHED),
			(snap) => {
				const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Record<string, unknown> & { id: string; art?: string });
				this.program = ((docs.find((d) => d.id === 'program')?.punkter as ProgramPunkt[]) ?? []);
				this.log = docs.filter((d) => d.art === 'traening' || d.art === 'kost') as unknown as LogPost[];
				this.prover = docs.filter((d) => d.art === 'prove') as unknown as Prove[];
				this.ready = true;
				this.error = '';
			},
			(err) => {
				this.error = err.code === 'permission-denied' ? 'Ingen adgang til sundhedsdata endnu.' : err.message;
				this.ready = true;
			}
		);
	}
}

export const sundhed = new Sundhed();
