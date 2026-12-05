<script lang="ts">
	import { authState } from '$lib/auth.svelte';
	import { page } from '$app/state';
	import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
	import { getDb } from '$lib/firebase/client';
	import { BANKS, newSectionId, renderMarkdown, vidensbank, type Section } from '$lib/vidensbank.svelte';

	const id = $derived(page.params.id ?? '');
	const bank = $derived(vidensbank.bank(id));
	const sections = $derived(bank?.sections ?? []);

	/** '' = nothing open, 'intro', a section id, or 'new'. */
	let editing = $state('');
	let draftTitle = $state('');
	let draftBody = $state('');
	let status = $state('');
	let busy = $state(false);

	// Wait for the owner's login before reading: an early read is denied and not retried.
	$effect(() => {
		if (authState.isOwner) vidensbank.listen();
	});

	function open(key: string, title = '', body = '') {
		editing = key;
		draftTitle = title;
		draftBody = body;
		status = '';
	}

	function close() {
		editing = '';
		draftTitle = '';
		draftBody = '';
	}

	async function write(data: Record<string, unknown>) {
		busy = true;
		status = '';
		try {
			await updateDoc(doc(getDb(), BANKS, id), { ...data, updatedAt: serverTimestamp() });
			return true;
		} catch (error) {
			console.error(error);
			status = 'Kunne ikke gemme. Teksten står stadig i feltet.';
			return false;
		} finally {
			busy = false;
		}
	}

	async function saveSection(event: SubmitEvent) {
		event.preventDefault();
		const next: Section = { id: editing === 'new' ? newSectionId() : editing, title: draftTitle.trim(), body: draftBody.trimEnd() };
		const list = editing === 'new' ? [...sections, next] : sections.map((item) => (item.id === editing ? next : item));
		if (await write({ sections: list })) close();
	}

	async function saveIntro(event: SubmitEvent) {
		event.preventDefault();
		if (await write({ title: draftTitle.trim() || bank?.title || id, intro: draftBody.trimEnd() })) close();
	}

	async function remove(section: Section) {
		if (!confirm(`Slet sektionen «${section.title || 'uden titel'}»?`)) return;
		if (await write({ sections: sections.filter((item) => item.id !== section.id) })) close();
	}

	async function move(index: number, step: number) {
		const target = index + step;
		if (target < 0 || target >= sections.length) return;
		const list = [...sections];
		[list[index], list[target]] = [list[target], list[index]];
		await write({ sections: list });
	}
</script>

<p class="crumb"><a href="/work/vidensbank">Vidensbank</a></p>

{#if vidensbank.error}
	<p class="status">{vidensbank.error}</p>
{:else if !vidensbank.ready}
	<p class="status">Henter …</p>
{:else if !bank}
	<p class="status">Banken findes ikke.</p>
{:else}
	<article class="vb">
		{#if editing === 'intro'}
			<form class="work-form" onsubmit={saveIntro}>
				<label>Titel <input bind:value={draftTitle} required /></label>
				<label>Indledning (markdown) <textarea bind:value={draftBody} rows="6"></textarea></label>
				<div class="row">
					<button type="submit" disabled={busy}>Gem</button>
					<button type="button" class="secondary" onclick={close}>Annuller</button>
				</div>
			</form>
		{:else}
			<header class="vb-head">
				<h2>{bank.title || bank.id}</h2>
				<button type="button" class="secondary" onclick={() => open('intro', bank.title, bank.intro)}>Ret</button>
			</header>
			{#if bank.intro}
				<div class="vb-md">{@html renderMarkdown(bank.intro)}</div>
			{/if}
		{/if}

		{#if sections.length > 1}
			<nav class="vb-toc" aria-label="Sektioner">
				{#each sections as section}
					<a href="#s-{section.id}">{section.title || 'Uden titel'}</a>
				{/each}
			</nav>
		{/if}

		{#each sections as section, index (section.id)}
			<section class="vb-section" id="s-{section.id}">
				{#if editing === section.id}
					<form class="work-form" onsubmit={saveSection}>
						<label>Overskrift <input bind:value={draftTitle} /></label>
						<label>Tekst (markdown) <textarea bind:value={draftBody} rows="14"></textarea></label>
						<div class="row">
							<button type="submit" disabled={busy}>Gem</button>
							<button type="button" class="secondary" onclick={close}>Annuller</button>
							<button type="button" class="secondary" onclick={() => remove(section)}>Slet</button>
						</div>
					</form>
				{:else}
					<header class="vb-head">
						<h3>{section.title || 'Uden titel'}</h3>
						<div class="row">
							<button type="button" class="secondary" onclick={() => open(section.id, section.title, section.body)}>Ret</button>
							<button type="button" class="secondary" aria-label="Flyt op" disabled={index === 0 || busy} onclick={() => move(index, -1)}>↑</button>
							<button type="button" class="secondary" aria-label="Flyt ned" disabled={index === sections.length - 1 || busy} onclick={() => move(index, 1)}>↓</button>
						</div>
					</header>
					<div class="vb-md">{@html renderMarkdown(section.body)}</div>
				{/if}
			</section>
		{/each}

		{#if editing === 'new'}
			<form class="work-form" onsubmit={saveSection}>
				<label>Overskrift <input bind:value={draftTitle} required /></label>
				<label>Tekst (markdown) <textarea bind:value={draftBody} rows="10"></textarea></label>
				<div class="row">
					<button type="submit" disabled={busy}>Tilføj</button>
					<button type="button" class="secondary" onclick={close}>Annuller</button>
				</div>
			</form>
		{:else}
			<div class="row vb-add"><button type="button" onclick={() => open('new')}>Ny sektion</button></div>
		{/if}
		<p class="status">{status}</p>
	</article>
{/if}
