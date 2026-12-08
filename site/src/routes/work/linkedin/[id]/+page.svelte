<script lang="ts">
	import { authState } from '$lib/auth.svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
	import { getDb } from '$lib/firebase/client';
	import { Editable } from '@simmoe/svelte-cms';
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
	import StatusDot from '$lib/work/Status.svelte';

	const DEFAULT_TEMAER = ['AI i undervisningen', 'Informatik og digital dannelse', 'Reformen og teknikfag'];

	const id = $derived(page.params.id ?? '');
	const post = $derived(linkedin.post(id));
	const readings = $derived([...(post?.stats ?? [])].sort((a, b) => b.at.localeCompare(a.at)));
	const temaer = $derived([...new Set([...DEFAULT_TEMAER, ...linkedin.posts.map((item) => item.tema ?? '')])].filter(Boolean).sort());

	let status = $state('');
	let copied = $state(false);
	let busy = $state(false);
	/** The text while it is being written, for the live word count; null when the editor is closed. */
	let liveText = $state<string | null>(null);
	let newViews = $state<number | null>(null);
	let newReactions = $state<number | null>(null);
	let newComments = $state<number | null>(null);

	const shownText = $derived(liveText ?? post?.text ?? '');
	const words = $derived(wordCount(shownText));

	// Wait for the owner's login before reading: an early read is denied and not retried.
	$effect(() => {
		if (authState.isOwner) linkedin.listen();
	});

	/** Saves fields on the post. Throws on failure, so an open editor keeps the text and shows the error. */
	async function write(data: Record<string, unknown>) {
		busy = true;
		status = '';
		try {
			await updateDoc(doc(getDb(), POSTS, id), { ...data, updatedAt: serverTimestamp() });
		} catch (error) {
			console.error(error);
			status = 'Kunne ikke gemme.';
			throw new Error('Kunne ikke gemme.');
		} finally {
			busy = false;
		}
	}

	const quiet = (data: Record<string, unknown>) => write(data).catch(() => {});

	function setStatus(value: PostStatus) {
		const data: Record<string, unknown> = { status: value };
		if (value === 'publiceret' && !post?.publishedAt) data.publishedAt = nowLocal().slice(0, 10);
		void quiet(data);
	}

	async function addReading(event: SubmitEvent) {
		event.preventDefault();
		const last = readings[0];
		const next: Reading = {
			at: nowLocal(),
			views: Number(newViews ?? last?.views) || 0,
			reactions: Number(newReactions ?? last?.reactions) || 0,
			comments: Number(newComments ?? last?.comments) || 0
		};
		const list = [...(post?.stats ?? []).filter((item) => item.at !== next.at), next];
		await quiet({ stats: list });
		newViews = newReactions = newComments = null;
	}

	async function removeReading(reading: Reading) {
		if (!confirm(`Slet aflæsningen fra ${danishDate(reading.at)}?`)) return;
		await quiet({ stats: (post?.stats ?? []).filter((item) => item.at !== reading.at) });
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
				<PageHeader eyebrow="LinkedIn" eyebrowHref="/work/linkedin">
					{#snippet heading()}
						<Editable inline format="plain" value={post.title ?? ''} placeholder="Arbejdstitel" onsave={(title) => write({ title })} />
					{/snippet}
				</PageHeader>
			</div>

			<aside class="w-aside">
				<div class="w-facts">
					<div class="w-facts-head"><p class="w-eyebrow">Om opslaget</p></div>
					<dl>
						<div>
							<dt>Status</dt>
							<dd class="w-pick-row">
								{#each STATUSES as option}
									<button type="button" class="w-pick" class:on={post.status === option} aria-pressed={post.status === option} disabled={busy} onclick={() => setStatus(option)}
										><StatusDot value={option} /></button
									>
								{/each}
							</dd>
						</div>
						<div>
							<dt>Tema</dt>
							<dd>
								<input class="w-inline" value={post.tema ?? ''} list="li-temaer" placeholder="Vælg eller skriv" aria-label="Tema" onchange={(e) => quiet({ tema: e.currentTarget.value.trim() })} />
								<datalist id="li-temaer">{#each temaer as value}<option {value}></option>{/each}</datalist>
							</dd>
						</div>
						<div>
							<dt>Afsender</dt>
							<dd>
								<select class="w-inline" value={post.afsender ?? 'eget'} aria-label="Afsender" onchange={(e) => quiet({ afsender: e.currentTarget.value })}>
									<option value="eget">Eget opslag</option>
									<option value="delt">Delt (fx en forening)</option>
								</select>
							</dd>
						</div>
						<div>
							<dt>Publiceret</dt>
							<dd><input class="w-inline" type="date" value={post.publishedAt ?? ''} aria-label="Publiceret" onchange={(e) => quiet({ publishedAt: e.currentTarget.value })} /></dd>
						</div>
						<div>
							<dt>Link</dt>
							<dd class="li-link">
								<input class="w-inline" type="url" value={post.url ?? ''} placeholder="Indsæt link" aria-label="Link" onchange={(e) => quiet({ url: e.currentTarget.value.trim() })} />
								{#if post.url}<a href={post.url} target="_blank" rel="noopener" aria-label="Åbn på LinkedIn">↗</a>{/if}
							</dd>
						</div>
					</dl>
				</div>

				{#if post.status === 'publiceret' || readings.length}
					<div class="li-readings">
						<p class="w-eyebrow">Stats</p>
						<form onsubmit={addReading}>
							<table class="li-table">
								<thead><tr><th>Aflæst</th><th>Vis.</th><th>Reak.</th><th>Kom.</th><th aria-label="Gem eller slet"></th></tr></thead>
								<tbody>
									<tr class="li-new">
										<td>Ny</td>
										<td><input type="number" min="0" inputmode="numeric" bind:value={newViews} placeholder={String(readings[0]?.views ?? 0)} aria-label="Visninger" /></td>
										<td><input type="number" min="0" inputmode="numeric" bind:value={newReactions} placeholder={String(readings[0]?.reactions ?? 0)} aria-label="Reaktioner" /></td>
										<td><input type="number" min="0" inputmode="numeric" bind:value={newComments} placeholder={String(readings[0]?.comments ?? 0)} aria-label="Kommentarer" /></td>
										<td><button type="submit" class="w-icon" aria-label="Gem aflæsning nu" disabled={busy || (newViews === null && newReactions === null && newComments === null)}>↵</button></td>
									</tr>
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
						</form>
					</div>
				{/if}
			</aside>

			<article class="w-doc-main">
				<section class="w-doc-section">
					<header class="w-doc-section-head">
						<h2>Tekst</h2>
						{#if post.text}
							<div class="w-tools w-tools-on"><button type="button" class="w-quiet" onclick={copyText}>{copied ? 'Kopieret' : 'Kopiér'}</button></div>
						{/if}
					</header>
					<div class="li-text">
						<Editable
							format="plain"
							value={post.text ?? ''}
							placeholder="Skriv opslaget, som det skal stå på LinkedIn …"
							oninput={(text) => (liveText = text)}
							onsave={(text) => write({ text })}
						/>
					</div>
					<p class="li-words" class:off={words < WORDS_MIN || words > WORDS_MAX}>
						{words} ord · mål {WORDS_MIN}–{WORDS_MAX}{#if firstLine(shownText)} · første linje: {firstLine(shownText).length} tegn{/if}
					</p>
				</section>

				<section class="w-doc-section">
					<header class="w-doc-section-head"><h2>Noter og kilder</h2></header>
					<Editable value={post.notes ?? ''} placeholder="Kilder, kommentarer, svar …" class="w-prose" onsave={(notes) => write({ notes })} />
				</section>

				<div class="w-actions w-doc-end">
					<button type="button" class="w-quiet w-push" disabled={busy} onclick={removePost}>Slet opslag</button>
				</div>
				<p class="w-note">{status}</p>
			</article>
		</div>
	{/if}
</div>
