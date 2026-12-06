<script lang="ts">
	import { authState } from '$lib/auth.svelte';
	import { goto } from '$app/navigation';
	import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
	import { getDb } from '$lib/firebase/client';
	import { renderMarkdown } from '$lib/vidensbank.svelte';
	import {
		GUIDE_ID,
		POSTS,
		STATUSES,
		WORDS_MAX,
		WORDS_MIN,
		danishDate,
		firstLine,
		formatNumber,
		latest,
		linkedin,
		wordCount,
		type Post
	} from '$lib/linkedin.svelte';
	import PageHeader from '$lib/work/PageHeader.svelte';
	import Empty from '$lib/work/Empty.svelte';
	import Status from '$lib/work/Status.svelte';

	type Sort = 'nyeste' | 'views' | 'reactions' | 'comments';
	const SORTS: { key: Sort; label: string }[] = [
		{ key: 'nyeste', label: 'Nyeste' },
		{ key: 'views', label: 'Visninger' },
		{ key: 'reactions', label: 'Reaktioner' },
		{ key: 'comments', label: 'Kommentarer' }
	];

	let query = $state('');
	let pickedStatus = $state<string[]>([]);
	let pickedTema = $state<string[]>([]);
	let sort = $state<Sort>('nyeste');
	let editingGuide = $state(false);
	let draftGuide = $state('');
	let status = $state('');
	let busy = $state(false);

	// Wait for the owner's login before reading: an early read is denied and not retried.
	$effect(() => {
		if (authState.isOwner) linkedin.listen();
	});

	const temaer = $derived(
		[...new Set(linkedin.posts.map((post) => post.tema).filter((value): value is string => !!value))].sort((a, b) =>
			a.localeCompare(b, 'da')
		)
	);
	const statuses = $derived(STATUSES.filter((value) => linkedin.posts.some((post) => post.status === value)));
	const counts = $derived(Object.fromEntries(STATUSES.map((value) => [value, linkedin.posts.filter((post) => post.status === value).length])));

	/** Published date, else last change, as a sortable string. */
	function when(post: Post) {
		if (post.publishedAt) return post.publishedAt;
		const seconds = post.updatedAt?.seconds ?? post.createdAt?.seconds;
		return seconds ? new Date(seconds * 1000).toISOString() : '';
	}

	const shown = $derived.by(() => {
		const words = query.toLowerCase().split(/\s+/).filter(Boolean);
		const list = linkedin.posts.filter((post) => {
			if (pickedStatus.length && !pickedStatus.includes(post.status ?? '')) return false;
			if (pickedTema.length && !pickedTema.includes(post.tema ?? '')) return false;
			if (!words.length) return true;
			const text = [post.title, post.tema, post.text, post.notes].join(' ').toLowerCase();
			return words.every((word) => text.includes(word));
		});
		return list.sort((a, b) => {
			if (sort !== 'nyeste') {
				const diff = (latest(b)?.[sort] ?? -1) - (latest(a)?.[sort] ?? -1);
				if (diff) return diff;
			}
			return when(b).localeCompare(when(a));
		});
	});

	function toggle(list: string[], value: string) {
		return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
	}

	const filtering = $derived(!!query.trim() || pickedStatus.length > 0 || pickedTema.length > 0);

	function clearFilters() {
		query = '';
		pickedStatus = [];
		pickedTema = [];
	}

	async function create() {
		busy = true;
		status = '';
		try {
			const id = 'opslag-' + Date.now().toString(36);
			await setDoc(doc(getDb(), POSTS, id), {
				status: 'idé',
				title: 'Nyt opslag',
				tema: '',
				afsender: 'eget',
				text: '',
				notes: '',
				url: '',
				publishedAt: '',
				stats: [],
				createdAt: serverTimestamp(),
				updatedAt: serverTimestamp()
			});
			await goto(`/work/linkedin/${id}?ny=1`);
		} catch (error) {
			console.error(error);
			status = 'Kunne ikke oprette opslaget.';
		} finally {
			busy = false;
		}
	}

	async function saveGuide(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		try {
			await setDoc(doc(getDb(), POSTS, GUIDE_ID), { body: draftGuide.trimEnd(), updatedAt: serverTimestamp() });
			editingGuide = false;
		} catch (error) {
			console.error(error);
			status = 'Kunne ikke gemme retningslinjerne.';
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head><title>LinkedIn</title></svelte:head>

<div class="w-page w-page-wide">
	<PageHeader eyebrow="Samlinger" title="LinkedIn">
		{#snippet actions()}
			<button type="button" class="w-btn primary" onclick={create} disabled={busy || !linkedin.ready || !!linkedin.error}>Nyt opslag</button>
		{/snippet}
	</PageHeader>
	<p class="w-note">{status}</p>

	{#if linkedin.error}
		<p class="w-note">{linkedin.error}</p>
	{:else if !linkedin.ready}
		<p class="w-note">Henter …</p>
	{:else}
		<p class="li-tally">
			{#each STATUSES as value}
				<span><strong>{counts[value]}</strong> {value === 'idé' ? 'idéer' : value === 'kladde' ? 'kladder' : 'publiceret'}</span>
			{/each}
		</p>

		<details class="li-guide" open={editingGuide}>
			<summary>Retningslinjer</summary>
			{#if editingGuide}
				<form class="w-editor" onsubmit={saveGuide}>
					<textarea class="w-area" bind:value={draftGuide} rows="16" aria-label="Retningslinjer (markdown)"></textarea>
					<div class="w-actions">
						<button type="submit" class="w-btn primary" disabled={busy}>Gem</button>
						<button type="button" class="w-link" onclick={() => (editingGuide = false)}>Annuller</button>
					</div>
				</form>
			{:else}
				<div class="w-prose li-guide-body">
					{#if linkedin.guide}{@html renderMarkdown(linkedin.guide)}{:else}<p>Ingen retningslinjer endnu.</p>{/if}
				</div>
				<button
					type="button"
					class="w-quiet"
					onclick={() => {
						draftGuide = linkedin.guide;
						editingGuide = true;
					}}>Ret</button
				>
			{/if}
		</details>

		<div class="w-filters">
			<input class="w-field w-search" type="search" bind:value={query} placeholder="Søg i opslagene" aria-label="Søg" />
			<div class="w-filter-groups">
				<div class="w-filter" role="group" aria-label="Sortér">
					<span class="w-eyebrow">Sortér</span>
					<div class="w-chips">
						{#each SORTS as option}
							<button type="button" class="w-chip" class:on={sort === option.key} aria-pressed={sort === option.key} onclick={() => (sort = option.key)}
								>{option.label}</button
							>
						{/each}
					</div>
				</div>
				{#if statuses.length}
					<div class="w-filter" role="group" aria-label="Status">
						<span class="w-eyebrow">Status</span>
						<div class="w-chips">
							{#each statuses as value}
								<button
									type="button"
									class="w-chip"
									class:on={pickedStatus.includes(value)}
									aria-pressed={pickedStatus.includes(value)}
									onclick={() => (pickedStatus = toggle(pickedStatus, value))}>{value}</button
								>
							{/each}
						</div>
					</div>
				{/if}
				{#if temaer.length}
					<div class="w-filter" role="group" aria-label="Tema">
						<span class="w-eyebrow">Tema</span>
						<div class="w-chips">
							{#each temaer as value}
								<button
									type="button"
									class="w-chip"
									class:on={pickedTema.includes(value)}
									aria-pressed={pickedTema.includes(value)}
									onclick={() => (pickedTema = toggle(pickedTema, value))}>{value}</button
								>
							{/each}
						</div>
					</div>
				{/if}
			</div>
			<p class="w-meta w-count">
				{shown.length === linkedin.posts.length ? `${shown.length} opslag` : `${shown.length} af ${linkedin.posts.length} opslag`}
				{#if filtering}<button type="button" class="w-link" onclick={clearFilters}>Nulstil</button>{/if}
			</p>
		</div>

		{#if shown.length}
			<ul class="w-cards li-cards">
				{#each shown as post (post.id)}
					{@const reading = latest(post)}
					{@const words = wordCount(post.text)}
					<li>
						<a class="w-card li-card" href="/work/linkedin/{post.id}">
							{#if reading}
								<span class="li-panel li-panel-stats">
									<span class="li-stat li-stat-main" class:lead={sort === 'views' || sort === 'nyeste'}>
										<span class="li-num">{formatNumber(reading.views)}</span><span class="li-unit">visninger</span>
									</span>
									<span class="li-stat-row">
										<span class="li-stat" class:lead={sort === 'reactions'}
											><span class="li-num">{formatNumber(reading.reactions)}</span><span class="li-unit">reaktioner</span></span
										>
										<span class="li-stat" class:lead={sort === 'comments'}
											><span class="li-num">{formatNumber(reading.comments)}</span><span class="li-unit">kommentarer</span></span
										>
									</span>
									<span class="li-read">Aflæst {danishDate(reading.at)}</span>
								</span>
							{:else}
								<span class="li-panel li-panel-text">
									{#if post.text}
										<span class="li-first">{firstLine(post.text)}</span>
										<span class="li-words" class:off={words < WORDS_MIN || words > WORDS_MAX}>{words} ord · mål {WORDS_MIN}–{WORDS_MAX}</span>
									{:else}
										<span class="li-first li-empty-text">Ingen tekst endnu</span>
									{/if}
								</span>
							{/if}
							<span class="w-card-top">
								<Status value={post.status} />
								{#if post.publishedAt}<span class="w-meta">{danishDate(post.publishedAt)}</span>{/if}
								{#if post.afsender === 'delt'}<span class="w-meta">delt</span>{/if}
							</span>
							<span class="w-card-title">{post.title || 'Uden titel'}</span>
							{#if post.tema}<span class="w-card-tags">{post.tema}</span>{/if}
						</a>
					</li>
				{/each}
			</ul>
		{:else}
			<Empty text={linkedin.posts.length ? 'Ingen opslag passer på filteret.' : 'Ingen opslag endnu.'} />
		{/if}
	{/if}
</div>
