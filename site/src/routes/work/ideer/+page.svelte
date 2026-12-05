<script lang="ts">
	import { authState } from '$lib/auth.svelte';
	import { goto } from '$app/navigation';
	import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
	import { getDb } from '$lib/firebase/client';
	import { CARDS, STATUSES, ideer, type Card } from '$lib/ideer.svelte';
	import IdeaImage from '$lib/IdeaImage.svelte';

	type Kind = 'fag' | 'teknologi' | 'moduler' | 'niveau' | 'status';
	const KINDS: { key: Kind; label: string }[] = [
		{ key: 'fag', label: 'Fag' },
		{ key: 'teknologi', label: 'Teknologi' },
		{ key: 'status', label: 'Status' },
		{ key: 'moduler', label: 'Moduler' },
		{ key: 'niveau', label: 'Niveau' }
	];

	let query = $state('');
	let picked = $state<Record<Kind, string[]>>({ fag: [], teknologi: [], moduler: [], niveau: [], status: [] });
	let status = $state('');
	let busy = $state(false);

	// Wait for the owner's login before reading: an early read is denied and not retried.
	$effect(() => {
		if (authState.isOwner) ideer.listen();
	});

	function values(card: Card, kind: Kind): string[] {
		const value = card.tags?.[kind];
		if (Array.isArray(value)) return value;
		return value ? [value] : [];
	}

	const options = $derived(
		Object.fromEntries(
			KINDS.map(({ key }) => {
				const set = new Set(ideer.cards.flatMap((card) => values(card, key)));
				const list = [...set].sort((a, b) => a.localeCompare(b, 'da', { numeric: true }));
				if (key === 'status') list.sort((a, b) => STATUSES.indexOf(a as never) - STATUSES.indexOf(b as never));
				return [key, list];
			})
		) as Record<Kind, string[]>
	);

	const shown = $derived.by(() => {
		const words = query.toLowerCase().split(/\s+/).filter(Boolean);
		return ideer.cards.filter((card) => {
			for (const { key } of KINDS) {
				const want = picked[key];
				if (want.length && !values(card, key).some((value) => want.includes(value))) return false;
			}
			if (!words.length) return true;
			const text = [
				card.title,
				card.summary,
				...KINDS.flatMap(({ key }) => values(card, key)),
				...(card.sections ?? []).flatMap((section) => [section.title, section.body]),
				...(card.images ?? []).map((image) => image.caption)
			]
				.join(' ')
				.toLowerCase();
			return words.every((word) => text.includes(word));
		});
	});

	function toggle(kind: Kind, value: string) {
		const list = picked[kind];
		picked[kind] = list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
	}

	async function create() {
		busy = true;
		status = '';
		try {
			const id = 'kort-' + Date.now().toString(36);
			await setDoc(doc(getDb(), CARDS, id), {
				title: 'Nyt kort',
				summary: '',
				sections: [],
				tags: { fag: [], teknologi: [], moduler: '', niveau: '', status: 'idé' },
				images: [],
				order: Math.max(0, ...ideer.cards.map((card) => card.order ?? 0)) + 1,
				updatedAt: serverTimestamp()
			});
			await goto(`/work/ideer/${id}?ny=1`);
		} catch (error) {
			console.error(error);
			status = 'Kunne ikke oprette kortet.';
		} finally {
			busy = false;
		}
	}
</script>

<header class="vb-head">
	<h2>Idéer</h2>
	<button type="button" onclick={create} disabled={busy || !ideer.ready || !!ideer.error}>Nyt kort</button>
</header>
<p class="status">{status}</p>

{#if ideer.error}
	<p class="status">{ideer.error}</p>
{:else if !ideer.ready}
	<p class="status">Henter …</p>
{:else}
	<div class="idea-filters">
		<input type="search" bind:value={query} placeholder="Søg i kortene" aria-label="Søg" />
		{#each KINDS as kind}
			{#if options[kind.key].length}
				<div class="idea-chips" role="group" aria-label={kind.label}>
					<span class="idea-chips-label">{kind.label}</span>
					{#each options[kind.key] as value}
						<button
							type="button"
							class="chip"
							class:on={picked[kind.key].includes(value)}
							aria-pressed={picked[kind.key].includes(value)}
							onclick={() => toggle(kind.key, value)}>{value}</button
						>
					{/each}
				</div>
			{/if}
		{/each}
	</div>

	<ul class="idea-grid">
		{#each shown as card (card.id)}
			<li>
				<a class="idea-card" href="/work/ideer/{card.id}">
					{#if card.images?.length}
						<IdeaImage path={card.images[0].path} class="idea-thumb" />
					{/if}
					<span class="idea-card-body">
						<span class="idea-card-title">{card.title || 'Uden titel'}</span>
						{#if card.summary}<span class="idea-card-summary">{card.summary}</span>{/if}
						<span class="idea-tags">
							{#if card.tags?.status}<span class="tag status-{card.tags.status}">{card.tags.status}</span>{/if}
							{#each [...values(card, 'fag'), ...values(card, 'teknologi')] as tag}
								<span class="tag">{tag}</span>
							{/each}
							{#if card.tags?.moduler}<span class="tag plain">{card.tags.moduler} moduler</span>{/if}
							{#if card.tags?.niveau}<span class="tag plain">{card.tags.niveau}</span>{/if}
						</span>
					</span>
				</a>
			</li>
		{:else}
			<li class="meta">{ideer.cards.length ? 'Ingen kort passer på filteret.' : 'Ingen kort endnu.'}</li>
		{/each}
	</ul>
{/if}
