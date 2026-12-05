<script lang="ts">
	import { authState } from '$lib/auth.svelte';
	import { page } from '$app/state';
	import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
	import { getDb } from '$lib/firebase/client';
	import { BANKS, newSectionId, renderMarkdown, vidensbank, type Section } from '$lib/vidensbank.svelte';
	import PageHeader from '$lib/work/PageHeader.svelte';
	import Empty from '$lib/work/Empty.svelte';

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

<svelte:head><title>{bank?.title || 'Vidensbank'}</title></svelte:head>

{#snippet sectionForm(submit: string, rows: number, onremove?: () => void)}
	<form class="w-editor" onsubmit={saveSection}>
		<input class="w-field w-field-heading" bind:value={draftTitle} placeholder="Overskrift" aria-label="Overskrift" required={editing === 'new'} />
		<textarea class="w-area" bind:value={draftBody} {rows} placeholder="Tekst i markdown" aria-label="Tekst (markdown)"></textarea>
		<div class="w-actions">
			<button type="submit" class="w-btn primary" disabled={busy}>{submit}</button>
			<button type="button" class="w-link" onclick={close}>Annuller</button>
			{#if onremove}<button type="button" class="w-quiet w-push" onclick={onremove}>Slet sektion</button>{/if}
		</div>
	</form>
{/snippet}

<div class="w-page w-page-wide">
	{#if vidensbank.error}
		<p class="w-note">{vidensbank.error}</p>
	{:else if !vidensbank.ready}
		<p class="w-note">Henter …</p>
	{:else if !bank}
		<PageHeader eyebrow="Vidensbank" eyebrowHref="/work/vidensbank" title="Banken findes ikke" />
	{:else}
		<div class="w-doc" class:has-toc={sections.length > 1}>
			<article class="w-doc-main">
				{#if editing === 'intro'}
					<a class="w-eyebrow w-eyebrow-link" href="/work/vidensbank">Vidensbank</a>
					<form class="w-editor w-editor-head" onsubmit={saveIntro}>
						<input class="w-field w-field-title" bind:value={draftTitle} aria-label="Titel" required />
						<textarea class="w-area" bind:value={draftBody} rows="6" placeholder="Indledning i markdown" aria-label="Indledning (markdown)"></textarea>
						<div class="w-actions">
							<button type="submit" class="w-btn primary" disabled={busy}>Gem</button>
							<button type="button" class="w-link" onclick={close}>Annuller</button>
						</div>
					</form>
				{:else}
					<PageHeader eyebrow="Vidensbank" eyebrowHref="/work/vidensbank" title={bank.title || bank.id}>
						{#snippet actions()}
							<button type="button" class="w-quiet" onclick={() => open('intro', bank.title, bank.intro)}>Ret</button>
						{/snippet}
					</PageHeader>
					{#if bank.intro}
						<div class="w-prose w-intro">{@html renderMarkdown(bank.intro)}</div>
					{/if}
				{/if}

				{#each sections as section, index (section.id)}
					<section class="w-doc-section" id="s-{section.id}">
						{#if editing === section.id}
							{@render sectionForm('Gem', 14, () => remove(section))}
						{:else}
							<header class="w-doc-section-head">
								<h2>{section.title || 'Uden titel'}</h2>
								<div class="w-tools">
									<button type="button" class="w-quiet" onclick={() => open(section.id, section.title, section.body)}>Ret</button>
									<button type="button" class="w-icon" aria-label="Flyt op" disabled={index === 0 || busy} onclick={() => move(index, -1)}>↑</button>
									<button type="button" class="w-icon" aria-label="Flyt ned" disabled={index === sections.length - 1 || busy} onclick={() => move(index, 1)}>↓</button>
								</div>
							</header>
							<div class="w-prose">{@html renderMarkdown(section.body)}</div>
						{/if}
					</section>
				{:else}
					{#if editing !== 'new'}<Empty text="Ingen sektioner endnu." />{/if}
				{/each}

				{#if editing === 'new'}
					<section class="w-doc-section">{@render sectionForm('Tilføj', 10)}</section>
				{:else}
					<div class="w-actions w-doc-end">
						<button type="button" class="w-btn" onclick={() => open('new')}>Ny sektion</button>
					</div>
				{/if}
				<p class="w-note">{status}</p>
			</article>

			{#if sections.length > 1}
				<nav class="w-toc" aria-label="Sektioner">
					<p class="w-eyebrow">Indhold</p>
					<ol>
						{#each sections as section, index}
							<li><a href="#s-{section.id}"><span class="w-num">{index + 1}</span>{section.title || 'Uden titel'}</a></li>
						{/each}
					</ol>
				</nav>
			{/if}
		</div>
	{/if}
</div>
