<script lang="ts">
	import { authState } from '$lib/auth.svelte';
	import { goto } from '$app/navigation';
	import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
	import { getDb } from '$lib/firebase/client';
	import { CARDS, STATUSES, ideer, type Card } from '$lib/ideer.svelte';
	import IdeaImage from '$lib/IdeaImage.svelte';
	import PageHeader from '$lib/work/PageHeader.svelte';
	import Empty from '$lib/work/Empty.svelte';
	import Status from '$lib/work/Status.svelte';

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

	const filtering = $derived(!!query.trim() || KINDS.some(({ key }) => picked[key].length));

	function clearFilters() {
		query = '';
		picked = { fag: [], teknologi: [], moduler: [], niveau: [], status: [] };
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

<svelte:head><title>Idéer</title></svelte:head>

<div class="w-page w-page-wide">
	<PageHeader eyebrow="Samlinger" title="Idéer">
		{#snippet actions()}
			<button type="button" class="w-btn primary" onclick={create} disabled={busy || !ideer.ready || !!ideer.error}>Nyt kort</button>
		{/snippet}
	</PageHeader>
	<p class="w-note">{status}</p>

	{#if ideer.error}
		<p class="w-note">{ideer.error}</p>
	{:else if !ideer.ready}
		<p class="w-note">Henter …</p>
	{:else}
		<div class="w-filters">
			<input class="w-field w-search" type="search" bind:value={query} placeholder="Søg i kortene" aria-label="Søg" />
			<div class="w-filter-groups">
				{#each KINDS as kind}
					{#if options[kind.key].length}
						<div class="w-filter" role="group" aria-label={kind.label}>
							<span class="w-eyebrow">{kind.label}</span>
							<div class="w-chips">
								{#each options[kind.key] as value}
									<button
										type="button"
										class="w-chip"
										class:on={picked[kind.key].includes(value)}
										aria-pressed={picked[kind.key].includes(value)}
										onclick={() => toggle(kind.key, value)}>{value}</button
									>
								{/each}
							</div>
						</div>
					{/if}
				{/each}
			</div>
			<p class="w-meta w-count">
				{shown.length === ideer.cards.length ? `${shown.length} kort` : `${shown.length} af ${ideer.cards.length} kort`}
				{#if filtering}<button type="button" class="w-link" onclick={clearFilters}>Nulstil</button>{/if}
			</p>
		</div>

		{#if shown.length}
			<ul class="w-cards">
				{#each shown as card (card.id)}
					{@const tags = [...values(card, 'fag'), ...values(card, 'teknologi')]}
					<li>
						<a class="w-card" href="/work/ideer/{card.id}">
							<span class="w-card-media">
								{#if card.images?.length}
									<IdeaImage path={card.images[0].path} class={/\.(jpe?g|webp|heic)$/i.test(card.images[0].path) ? 'w-card-img' : 'w-card-img fit'} />
								{:else}
									<span class="w-card-blank" aria-hidden="true">{(card.title || '·').slice(0, 1)}</span>
								{/if}
							</span>
							<span class="w-card-top">
								<Status value={card.tags?.status} />
								{#if card.tags?.moduler}<span class="w-meta">{card.tags.moduler} moduler</span>{/if}
								{#if card.tags?.niveau}<span class="w-meta">{card.tags.niveau}</span>{/if}
							</span>
							<span class="w-card-title">{card.title || 'Uden titel'}</span>
							{#if card.summary}<span class="w-card-excerpt">{card.summary}</span>{/if}
							{#if tags.length}<span class="w-card-tags">{tags.join(' · ')}</span>{/if}
						</a>
					</li>
				{/each}
			</ul>
		{:else}
			<Empty text={ideer.cards.length ? 'Ingen kort passer på filteret.' : 'Ingen kort endnu.'} />
		{/if}
	{/if}
</div>
