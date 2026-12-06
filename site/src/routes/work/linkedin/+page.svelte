<script lang="ts">
	import { authState } from '$lib/auth.svelte';
	import { goto, replaceState } from '$app/navigation';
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
		type Post,
		type PostStatus
	} from '$lib/linkedin.svelte';
	import Empty from '$lib/work/Empty.svelte';

	type Sort = 'nyeste' | 'views' | 'reactions' | 'comments';
	const SORTS: { key: Sort; label: string }[] = [
		{ key: 'nyeste', label: 'Nyeste' },
		{ key: 'views', label: 'Flest visninger' },
		{ key: 'reactions', label: 'Flest reaktioner' },
		{ key: 'comments', label: 'Flest kommentarer' }
	];
	const GROUPS: { key: PostStatus; label: string }[] = [
		{ key: 'publiceret', label: 'Publiceret' },
		{ key: 'kladde', label: 'Kladder' },
		{ key: 'idé', label: 'Idéer' }
	];

	// Filters live in the URL and in sessionStorage, so they survive the way back from a post
	// and a click on LinkedIn in the menu. Read from location: page.url does not follow replaceState.
	const KEY = 'li-filters';
	const params = new URLSearchParams(location.search || sessionStorage.getItem(KEY) || '');
	let view = $state<'' | PostStatus>((STATUSES as readonly string[]).includes(params.get('status') ?? '') ? (params.get('status') as PostStatus) : '');
	let tema = $state(params.get('tema') ?? '');
	let sort = $state<Sort>(SORTS.some((item) => item.key === params.get('sort')) ? (params.get('sort') as Sort) : 'nyeste');
	let query = $state(params.get('q') ?? '');

	let showGuide = $state(false);
	let editingGuide = $state(false);
	let draftGuide = $state('');
	let status = $state('');
	let busy = $state(false);

	// Wait for the owner's login before reading: an early read is denied and not retried.
	$effect(() => {
		if (authState.isOwner) linkedin.listen();
	});

	$effect(() => {
		const url = new URL(location.href);
		if (url.pathname !== '/work/linkedin') return;
		const set = (key: string, value: string) => (value ? url.searchParams.set(key, value) : url.searchParams.delete(key));
		set('status', view);
		set('tema', tema);
		set('sort', sort === 'nyeste' ? '' : sort);
		set('q', query.trim());
		sessionStorage.setItem(KEY, url.search);
		if (url.href !== location.href) replaceState(url, {});
	});

	const temaer = $derived(
		[...new Set(linkedin.posts.map((post) => post.tema).filter((value): value is string => !!value))].sort((a, b) =>
			a.localeCompare(b, 'da')
		)
	);

	/** Published date, else creation, as a sortable string. */
	function when(post: Post) {
		if (post.publishedAt) return post.publishedAt;
		const seconds = post.createdAt?.seconds ?? post.updatedAt?.seconds;
		return seconds ? new Date(seconds * 1000).toISOString() : '';
	}

	const matching = $derived.by(() => {
		const words = query.toLowerCase().split(/\s+/).filter(Boolean);
		return linkedin.posts
			.filter((post) => {
				if (tema && post.tema !== tema) return false;
				if (!words.length) return true;
				const text = [post.title, post.tema, post.text, post.notes].join(' ').toLowerCase();
				return words.every((word) => text.includes(word));
			})
			.sort((a, b) => {
				if (sort !== 'nyeste') {
					const diff = (latest(b)?.[sort] ?? -1) - (latest(a)?.[sort] ?? -1);
					if (diff) return diff;
				}
				return when(b).localeCompare(when(a));
			});
	});

	const count = (key: PostStatus) => matching.filter((post) => post.status === key).length;
	const groups = $derived(
		GROUPS.filter((group) => !view || group.key === view).map((group) => ({
			...group,
			posts: matching.filter((post) => post.status === group.key)
		}))
	);
	const filtering = $derived(!!tema || !!query.trim());

	/** Views over time as an SVG polyline in a 100 × 28 box. */
	function spark(post: Post) {
		const list = [...(post.stats ?? [])].sort((a, b) => a.at.localeCompare(b.at));
		if (list.length < 2) return '';
		const times = list.map((item) => Date.parse(item.at));
		const t0 = Math.min(...times);
		const span = Math.max(...times) - t0 || 1;
		const max = Math.max(...list.map((item) => item.views)) || 1;
		return list.map((item, i) => `${((times[i] - t0) / span) * 100},${28 - (item.views / max) * 26}`).join(' ');
	}

	function gain(post: Post) {
		const list = [...(post.stats ?? [])].sort((a, b) => b.at.localeCompare(a.at));
		if (list.length < 2) return '';
		const diff = list[0].views - list[1].views;
		return diff > 0 ? `+${formatNumber(diff)} siden ${danishDate(list[1].at)}` : '';
	}

	/** Body after the hook line, for the excerpt. */
	function rest(text = '') {
		return text.trim().split('\n').slice(1).join('\n').trim();
	}

	async function create() {
		busy = true;
		status = '';
		try {
			const id = 'opslag-' + Date.now().toString(36);
			await setDoc(doc(getDb(), POSTS, id), {
				status: view === 'kladde' ? 'kladde' : 'idé',
				title: 'Nyt opslag',
				tema: tema,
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

<div class="w-page w-page-wide li-page">
	<header class="li-head">
		<h1 class="li-title">LinkedIn</h1>
		<div class="li-head-actions">
			<button type="button" class="w-quiet" aria-expanded={showGuide} onclick={() => (showGuide = !showGuide)}>Retningslinjer</button>
			<button type="button" class="w-btn primary" onclick={create} disabled={busy || !linkedin.ready || !!linkedin.error}>Nyt opslag</button>
		</div>
	</header>

	{#if showGuide}
		<section class="li-guide">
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
				<div class="w-actions">
					<button
						type="button"
						class="w-quiet"
						onclick={() => {
							draftGuide = linkedin.guide;
							editingGuide = true;
						}}>Ret</button
					>
					<button type="button" class="w-link" onclick={() => (showGuide = false)}>Luk</button>
				</div>
			{/if}
		</section>
	{/if}

	<div class="li-bar">
		<nav class="li-tabs" aria-label="Status">
			<button type="button" class:on={!view} aria-pressed={!view} onclick={() => (view = '')}>Alle <span>{matching.length}</span></button>
			{#each GROUPS as group}
				<button type="button" class:on={view === group.key} aria-pressed={view === group.key} onclick={() => (view = group.key)}
					>{group.label} <span>{count(group.key)}</span></button
				>
			{/each}
		</nav>
		<div class="li-controls">
			<select class="li-select" bind:value={tema} aria-label="Tema">
				<option value="">Alle temaer</option>
				{#each temaer as value}<option {value}>{value}</option>{/each}
			</select>
			<select class="li-select" bind:value={sort} aria-label="Sortér">
				{#each SORTS as option}<option value={option.key}>{option.label}</option>{/each}
			</select>
			<input class="li-search" type="search" bind:value={query} placeholder="Søg" aria-label="Søg" />
			{#if filtering}<button type="button" class="w-link li-reset" onclick={() => ((tema = ''), (query = ''))}>Nulstil</button>{/if}
		</div>
	</div>
	<p class="w-note">{status}</p>

	{#if linkedin.error}
		<p class="w-note">{linkedin.error}</p>
	{:else if !linkedin.ready}
		<p class="w-note">Henter …</p>
	{:else if !matching.length}
		<Empty text={linkedin.posts.length ? 'Ingen opslag passer på filteret.' : 'Ingen opslag endnu.'} />
	{:else}
		{#each groups as group (group.key)}
			{#if group.posts.length || view}
				<section class="li-group" data-status={group.key}>
					{#if !view}<h2 class="li-group-title">{group.label} <span>{group.posts.length}</span></h2>{/if}
					{#if !group.posts.length}
						<Empty text="Ingen her endnu." />
					{:else if group.key === 'publiceret'}
						<ul class="li-feed">
							{#each group.posts as post (post.id)}
								{@const reading = latest(post)}
								{@const line = spark(post)}
								<li>
									<a class="li-post" href="/work/linkedin/{post.id}">
										<span class="li-post-meta">
											{#if post.publishedAt}<span>{danishDate(post.publishedAt)}</span>{/if}
											{#if post.tema}<span>{post.tema}</span>{/if}
											{#if post.afsender === 'delt'}<span>delt</span>{/if}
										</span>
										<span class="li-hook">{firstLine(post.text) || post.title || 'Uden titel'}</span>
										{#if rest(post.text)}<span class="li-excerpt">{rest(post.text)}</span>{/if}
										<span class="li-stats">
											{#if reading}
												<span class="li-big" class:lead={sort === 'views' || sort === 'nyeste'}
													><b>{formatNumber(reading.views)}</b> visninger</span
												>
												<span class:lead={sort === 'reactions'}><b>{formatNumber(reading.reactions)}</b> reaktioner</span>
												<span class:lead={sort === 'comments'}><b>{formatNumber(reading.comments)}</b> kommentarer</span>
												{#if line}
													<svg class="li-spark" viewBox="-2 -2 104 32" preserveAspectRatio="none" aria-hidden="true">
														<polyline points={line} />
													</svg>
												{/if}
											{:else}
												<span class="li-nostats">Ingen stats endnu</span>
											{/if}
										</span>
										{#if gain(post)}<span class="li-gain">{gain(post)}</span>{/if}
									</a>
								</li>
							{/each}
						</ul>
					{:else}
						<ul class="li-notes">
							{#each group.posts as post (post.id)}
								{@const words = wordCount(post.text)}
								<li>
									<a class="li-note" href="/work/linkedin/{post.id}">
										{#if post.tema}<span class="li-note-tema">{post.tema}</span>{/if}
										<span class="li-note-title">{post.title || 'Uden titel'}</span>
										{#if post.text}
											<span class="li-note-excerpt">{firstLine(post.text)}</span>
										{:else if post.notes}
											<span class="li-note-excerpt">{post.notes.replace(/[#*>«»]/g, '')}</span>
										{/if}
										{#if words}
											<span class="li-meter" class:ok={words >= WORDS_MIN && words <= WORDS_MAX} class:over={words > WORDS_MAX}>
												<span class="li-meter-bar"><span style="width: {Math.min(100, (words / WORDS_MAX) * 100)}%"></span></span>
												<span>{words} ord</span>
											</span>
										{/if}
									</a>
								</li>
							{/each}
						</ul>
					{/if}
				</section>
			{/if}
		{/each}
	{/if}
</div>
