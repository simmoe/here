<script lang="ts">
	import { authState } from '$lib/auth.svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
	import { getDb } from '$lib/firebase/client';
	import { renderMarkdown } from '$lib/vidensbank.svelte';
	import {
		POSTS,
		STATUSES,
		WORDS_MAX,
		WORDS_MIN,
		danishDate,
		firstLine,
		formatNumber,
		linkedin,
		nowLocal,
		wordCount,
		type PostStatus,
		type Reading
	} from '$lib/linkedin.svelte';
	import PageHeader from '$lib/work/PageHeader.svelte';
	import Empty from '$lib/work/Empty.svelte';
	import StatusDot from '$lib/work/Status.svelte';

	const DEFAULT_TEMAER = ['AI i undervisningen', 'Informatik og digital dannelse', 'Reformen og teknikfag'];

	const id = $derived(page.params.id ?? '');
	const post = $derived(linkedin.post(id));
	const readings = $derived([...(post?.stats ?? [])].sort((a, b) => b.at.localeCompare(a.at)));
	const temaer = $derived([...new Set([...DEFAULT_TEMAER, ...linkedin.posts.map((item) => item.tema ?? '')])].filter(Boolean).sort());

	/** '' = nothing open, 'title', 'facts', 'text', 'notes' or 'reading'. */
	let editing = $state(page.url.searchParams.get('ny') ? 'title' : '');
	let draftTitle = $state('');
	let draftText = $state('');
	let draftStatus = $state<PostStatus>('idé');
	let draftTema = $state('');
	let draftAfsender = $state<'eget' | 'delt'>('eget');
	let draftUrl = $state('');
	let draftDate = $state('');
	let readAt = $state('');
	let readViews = $state<number | null>(null);
	let readReactions = $state<number | null>(null);
	let readComments = $state<number | null>(null);
	let status = $state('');
	let copied = $state(false);
	let busy = $state(false);
	let seededNew = false;

	const draftWords = $derived(wordCount(draftText));

	// Wait for the owner's login before reading: an early read is denied and not retried.
	$effect(() => {
		if (authState.isOwner) linkedin.listen();
	});

	// A post opened with ?ny=1 starts with the title field open.
	$effect(() => {
		if (post && editing === 'title' && !seededNew) {
			seededNew = true;
			draftTitle = post.title ?? '';
		}
	});

	function open(key: string) {
		editing = key;
		status = '';
		if (!post) return;
		if (key === 'title') draftTitle = post.title ?? '';
		if (key === 'text') draftText = post.text ?? '';
		if (key === 'notes') draftText = post.notes ?? '';
		if (key === 'facts') {
			draftStatus = post.status ?? 'idé';
			draftTema = post.tema ?? '';
			draftAfsender = post.afsender ?? 'eget';
			draftUrl = post.url ?? '';
			draftDate = post.publishedAt ?? '';
		}
		if (key === 'reading') {
			const last = readings[0];
			readAt = nowLocal();
			readViews = last?.views ?? null;
			readReactions = last?.reactions ?? null;
			readComments = last?.comments ?? null;
		}
	}

	function close() {
		editing = '';
	}

	async function write(data: Record<string, unknown>) {
		busy = true;
		status = '';
		try {
			await updateDoc(doc(getDb(), POSTS, id), { ...data, updatedAt: serverTimestamp() });
			return true;
		} catch (error) {
			console.error(error);
			status = 'Kunne ikke gemme. Teksten står stadig i feltet.';
			return false;
		} finally {
			busy = false;
		}
	}

	async function saveTitle(event: SubmitEvent) {
		event.preventDefault();
		if (await write({ title: draftTitle.trim() || post?.title || id })) close();
	}

	async function saveText(event: SubmitEvent) {
		event.preventDefault();
		const field = editing === 'notes' ? 'notes' : 'text';
		if (await write({ [field]: draftText.trimEnd() })) close();
	}

	async function saveFacts(event: SubmitEvent) {
		event.preventDefault();
		const data = {
			status: draftStatus,
			tema: draftTema.trim(),
			afsender: draftAfsender,
			url: draftUrl.trim(),
			publishedAt: draftDate || (draftStatus === 'publiceret' && !post?.publishedAt ? nowLocal().slice(0, 10) : '')
		};
		if (await write(data)) close();
	}

	async function addReading(event: SubmitEvent) {
		event.preventDefault();
		const next: Reading = {
			at: readAt || nowLocal(),
			views: Number(readViews) || 0,
			reactions: Number(readReactions) || 0,
			comments: Number(readComments) || 0
		};
		const list = [...(post?.stats ?? []).filter((item) => item.at !== next.at), next];
		if (await write({ stats: list })) close();
	}

	async function removeReading(reading: Reading) {
		if (!confirm(`Slet aflæsningen fra ${danishDate(reading.at)}?`)) return;
		await write({ stats: (post?.stats ?? []).filter((item) => item.at !== reading.at) });
	}

	async function copyText() {
		if (!post?.text) return;
		try {
			await navigator.clipboard.writeText(post.text);
			copied = true;
			setTimeout(() => (copied = false), 1600);
		} catch (error) {
			console.error(error);
			status = 'Kunne ikke kopiere teksten.';
		}
	}

	async function removePost() {
		if (!post || !confirm(`Slet opslaget «${post.title || id}»?`)) return;
		busy = true;
		try {
			await deleteDoc(doc(getDb(), POSTS, id));
			await goto('/work/linkedin');
		} catch (error) {
			console.error(error);
			status = 'Kunne ikke slette opslaget.';
		} finally {
			busy = false;
		}
	}

	/** Difference from the previous reading, e.g. '+428'. */
	function delta(index: number, key: 'views' | 'reactions' | 'comments') {
		const previous = readings[index + 1];
		if (!previous) return '';
		const diff = readings[index][key] - previous[key];
		return diff > 0 ? '+' + formatNumber(diff) : '';
	}
</script>

<svelte:head><title>{post?.title || 'LinkedIn'}</title></svelte:head>

<div class="w-page w-page-wide">
	{#if linkedin.error}
		<p class="w-note">{linkedin.error}</p>
	{:else if !linkedin.ready}
		<p class="w-note">Henter …</p>
	{:else if !post}
		<PageHeader eyebrow="LinkedIn" eyebrowHref="/work/linkedin" title="Opslaget findes ikke" />
	{:else}
		<div class="w-doc w-doc-idea">
			<div class="w-doc-head">
				{#if editing === 'title'}
					<a class="w-eyebrow w-eyebrow-link" href="/work/linkedin">LinkedIn</a>
					<form class="w-editor w-editor-head" onsubmit={saveTitle}>
						<input class="w-field w-field-title" bind:value={draftTitle} aria-label="Arbejdstitel" placeholder="Arbejdstitel" required />
						<div class="w-actions">
							<button type="submit" class="w-btn primary" disabled={busy}>Gem</button>
							<button type="button" class="w-link" onclick={close}>Annuller</button>
						</div>
					</form>
				{:else}
					<PageHeader eyebrow="LinkedIn" eyebrowHref="/work/linkedin" title={post.title || 'Uden titel'}>
						{#snippet actions()}
							<button type="button" class="w-quiet" onclick={() => open('title')}>Ret</button>
						{/snippet}
					</PageHeader>
				{/if}
			</div>

			<aside class="w-aside">
				{#if editing === 'facts'}
					<form class="w-editor w-tag-form" onsubmit={saveFacts}>
						<p class="w-eyebrow">Om opslaget</p>
						<label class="w-fieldset">
							<span class="w-field-label">Status</span>
							<select class="w-field" bind:value={draftStatus}>
								{#each STATUSES as option}<option value={option}>{option}</option>{/each}
							</select>
						</label>
						<label class="w-fieldset">
							<span class="w-field-label">Tema</span>
							<input class="w-field" bind:value={draftTema} list="li-temaer" placeholder="Vælg eller skriv" />
							<datalist id="li-temaer">
								{#each temaer as value}<option {value}></option>{/each}
							</datalist>
						</label>
						<label class="w-fieldset">
							<span class="w-field-label">Afsender</span>
							<select class="w-field" bind:value={draftAfsender}>
								<option value="eget">Eget opslag</option>
								<option value="delt">Delt (fx en forening)</option>
							</select>
						</label>
						<label class="w-fieldset"><span class="w-field-label">Publiceret</span><input class="w-field" type="date" bind:value={draftDate} /></label>
						<label class="w-fieldset"><span class="w-field-label">Link</span><input class="w-field" type="url" bind:value={draftUrl} placeholder="https://www.linkedin.com/…" /></label>
						<div class="w-actions">
							<button type="submit" class="w-btn primary" disabled={busy}>Gem</button>
							<button type="button" class="w-link" onclick={close}>Annuller</button>
						</div>
					</form>
				{:else}
					<div class="w-facts">
						<div class="w-facts-head">
							<p class="w-eyebrow">Om opslaget</p>
							<button type="button" class="w-quiet" onclick={() => open('facts')}>Ret</button>
						</div>
						<dl>
							<div><dt>Status</dt><dd>{#if post.status}<StatusDot value={post.status} />{:else}–{/if}</dd></div>
							<div><dt>Tema</dt><dd>{post.tema || '–'}</dd></div>
							<div><dt>Afsender</dt><dd>{post.afsender === 'delt' ? 'Delt' : 'Eget'}</dd></div>
							<div><dt>Publiceret</dt><dd>{post.publishedAt ? danishDate(post.publishedAt) : '–'}</dd></div>
							<div>
								<dt>Link</dt>
								<dd>{#if post.url}<a href={post.url} target="_blank" rel="noopener">Åbn på LinkedIn</a>{:else}–{/if}</dd>
							</div>
						</dl>
					</div>
				{/if}

				{#if post.status === 'publiceret' || readings.length}
					<div class="li-readings">
						<div class="w-facts-head">
							<p class="w-eyebrow">Stats</p>
							{#if editing !== 'reading'}<button type="button" class="w-quiet" onclick={() => open('reading')}>Ny aflæsning</button>{/if}
						</div>
						{#if editing === 'reading'}
							<form class="w-editor li-reading-form" onsubmit={addReading}>
								<label class="w-fieldset"><span class="w-field-label">Tidspunkt</span><input class="w-field" type="datetime-local" bind:value={readAt} required /></label>
								<div class="li-reading-nums">
									<label class="w-fieldset"><span class="w-field-label">Visninger</span><input class="w-field" type="number" min="0" inputmode="numeric" bind:value={readViews} required /></label>
									<label class="w-fieldset"><span class="w-field-label">Reaktioner</span><input class="w-field" type="number" min="0" inputmode="numeric" bind:value={readReactions} required /></label>
									<label class="w-fieldset"><span class="w-field-label">Kommentarer</span><input class="w-field" type="number" min="0" inputmode="numeric" bind:value={readComments} required /></label>
								</div>
								<div class="w-actions">
									<button type="submit" class="w-btn primary" disabled={busy}>Gem</button>
									<button type="button" class="w-link" onclick={close}>Annuller</button>
								</div>
							</form>
						{/if}
						{#if readings.length}
							<table class="li-table">
								<thead><tr><th>Aflæst</th><th>Vis.</th><th>Reak.</th><th>Kom.</th><th aria-label="Slet"></th></tr></thead>
								<tbody>
									{#each readings as reading, index (reading.at)}
										<tr class:first={index === 0}>
											<td>{danishDate(reading.at)}</td>
											<td>{formatNumber(reading.views)}{#if delta(index, 'views')}<small>{delta(index, 'views')}</small>{/if}</td>
											<td>{formatNumber(reading.reactions)}{#if delta(index, 'reactions')}<small>{delta(index, 'reactions')}</small>{/if}</td>
											<td>{formatNumber(reading.comments)}{#if delta(index, 'comments')}<small>{delta(index, 'comments')}</small>{/if}</td>
											<td><button type="button" class="w-icon" aria-label="Slet aflæsning" disabled={busy} onclick={() => removeReading(reading)}>×</button></td>
										</tr>
									{/each}
								</tbody>
							</table>
						{:else if editing !== 'reading'}
							<p class="w-meta">Ingen aflæsninger endnu.</p>
						{/if}
					</div>
				{/if}
			</aside>

			<article class="w-doc-main">
				<section class="w-doc-section">
					<header class="w-doc-section-head">
						<h2>Tekst</h2>
						{#if editing !== 'text'}
							<div class="w-tools w-tools-on">
								{#if post.text}<button type="button" class="w-quiet" onclick={copyText}>{copied ? 'Kopieret' : 'Kopiér'}</button>{/if}
								<button type="button" class="w-quiet" onclick={() => open('text')}>Ret</button>
							</div>
						{/if}
					</header>
					{#if editing === 'text'}
						<form class="w-editor" onsubmit={saveText}>
							<textarea class="w-area li-area" bind:value={draftText} rows="16" placeholder="Opslaget, som det skal stå på LinkedIn" aria-label="Tekst"></textarea>
							<p class="li-words" class:off={draftWords < WORDS_MIN || draftWords > WORDS_MAX}>
								{draftWords} ord · mål {WORDS_MIN}–{WORDS_MAX}{#if firstLine(draftText)} · første linje: {firstLine(draftText).length} tegn{/if}
							</p>
							<div class="w-actions">
								<button type="submit" class="w-btn primary" disabled={busy}>Gem</button>
								<button type="button" class="w-link" onclick={close}>Annuller</button>
							</div>
						</form>
					{:else if post.text}
						<div class="li-text">{post.text}</div>
						<p class="li-words" class:off={wordCount(post.text) < WORDS_MIN || wordCount(post.text) > WORDS_MAX}>
							{wordCount(post.text)} ord · mål {WORDS_MIN}–{WORDS_MAX}
						</p>
					{:else}
						<Empty text="Ingen tekst endnu." />
					{/if}
				</section>

				<section class="w-doc-section">
					<header class="w-doc-section-head">
						<h2>Noter og kilder</h2>
						{#if editing !== 'notes'}
							<div class="w-tools w-tools-on"><button type="button" class="w-quiet" onclick={() => open('notes')}>Ret</button></div>
						{/if}
					</header>
					{#if editing === 'notes'}
						<form class="w-editor" onsubmit={saveText}>
							<textarea class="w-area" bind:value={draftText} rows="10" placeholder="Kilder, kommentarer, svar – markdown" aria-label="Noter (markdown)"></textarea>
							<div class="w-actions">
								<button type="submit" class="w-btn primary" disabled={busy}>Gem</button>
								<button type="button" class="w-link" onclick={close}>Annuller</button>
							</div>
						</form>
					{:else if post.notes}
						<div class="w-prose">{@html renderMarkdown(post.notes)}</div>
					{:else}
						<Empty text="Ingen noter endnu." />
					{/if}
				</section>

				<div class="w-actions w-doc-end">
					<button type="button" class="w-quiet w-push" disabled={busy} onclick={removePost}>Slet opslag</button>
				</div>
				<p class="w-note">{status}</p>
			</article>
		</div>
	{/if}
</div>
