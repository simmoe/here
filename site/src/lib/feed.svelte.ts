import { collection, limit, onSnapshot, orderBy, query, type Unsubscribe } from 'firebase/firestore';
import { getDb } from './firebase/client';

/**
 * One line per request Simon makes in any Claude thread, written by
 * personal-assistant/scripts/feed.mjs (UserPromptSubmit hook on both Macs). Owner read only.
 */
export const FEED = 'here_private_feed';

export type FeedItem = {
	id: string;
	overskrift?: string;
	emne?: string;
	maskine?: string;
	repo?: string;
	kilde?: string;
	tid?: { seconds?: number };
};

class Feed {
	list = $state<FeedItem[]>([]);
	ready = $state(false);
	error = $state('');
	#stop: Unsubscribe | null = null;

	listen() {
		if (this.#stop) return;
		this.#stop = onSnapshot(
			query(collection(getDb(), FEED), orderBy('tid', 'desc'), limit(200)),
			(snap) => {
				this.list = snap.docs.map((item) => ({ id: item.id, ...item.data() }) as FeedItem);
				this.ready = true;
				this.error = '';
			},
			(err) => {
				this.error = err.code === 'permission-denied' ? 'Ingen adgang til feedet endnu.' : err.message;
				this.ready = true;
			}
		);
	}
}

export const feed = new Feed();
