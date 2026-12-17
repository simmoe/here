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
	/** dagligt only: done every day from `start` with `standard`, unless the day has an exception. */
	auto?: boolean;
	standard?: string;
};
export type LogPost = { id: string; art: 'traening' | 'kost'; dato: string; aktivitet: string; note?: string; antal?: number; variant?: string; sprunget?: boolean };
export type Prove = {
	id: string;
	art: 'prove';
	dato: string;
	analyse: string;
	vaerdi: number | string;
	enhed?: string;
	lav?: number;
	hoj?: number;
	kilde?: string;
	npu?: string;
	markering?: 'Normal' | 'Forhoejet' | 'Nedsat';
	refTekst?: string;
	type?: 'biokemi' | 'mikrobiologi';
};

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
				const alle = docs.filter((d) => d.art === 'prove') as unknown as Prove[];
				// sundhed.dk is the source of record; another source's value is hidden on a day sundhed.dk covers.
				const covered = new Set(alle.filter((p) => p.kilde === 'sundhed.dk').map((p) => p.dato));
				this.prover = alle.filter((p) => p.kilde === 'sundhed.dk' || !covered.has(p.dato));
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
