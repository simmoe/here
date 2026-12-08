<script lang="ts">
	import { authState } from '$lib/auth.svelte';
	import { page } from '$app/state';
	import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
	import { getDb } from '$lib/firebase/client';
	import { Editable } from '@simmoe/svelte-cms';
	import { BANKS, newSectionId, vidensbank, type Section } from '$lib/vidensbank.svelte';
	import PageHeader from '$lib/work/PageHeader.svelte';

	const id = $derived(page.params.id ?? '');
	const bank = $derived(vidensbank.bank(id));
	const sections = $derived(bank?.sections ?? []);

	let status = $state('');
	let busy = $state(false);

	// Wait for the owner's login before reading: an early read is denied and not retried.
	$effect(() => {
		if (authState.isOwner) vidensbank.listen();
	});

	/** Saves fields on the bank. Throws on failure, so an open editor keeps the text and shows the error. */
	async function write(data: Record<string, unknown>) {
		busy = true;
		status = '';
		try {
			await updateDoc(doc(getDb(), BANKS, id), { ...data, updatedAt: serverTimestamp() });
		} catch (error) {
			console.error(error);
			status = 'Kunne ikke gemme.';
			throw new Error('Kunne ikke gemme.');
		} finally {
			busy = false;
		}
	}

	const quiet = (data: Record<string, unknown>) => write(data).catch(() => {});

	function saveSection(sectionId: string, patch: Partial<Section>) {
		return write({ sections: sections.map((item) => (item.id === sectionId ? { ...item, ...patch } : item)) });
	}

	async function addSection() {
		const next: Section = { id: newSectionId(), title: '', body: '' };
		await quiet({ sections: [...sections, next] });
		requestAnimationFrame(() => document.getElementById(`s-${next.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
	}

	async function remove(section: Section) {
		if ((section.title || section.body) && !confirm(`Slet sektionen «${section.title || 'uden titel'}»?`)) return;
		await quiet({ sections: sections.filter((item) => item.id !== section.id) });
	}

	async function move(index: number, step: number) {
		const target = index + step;
		if (target < 0 || target >= sections.length) return;
		const list = [...sections];
		[list[index], list[target]] = [list[target], list[index]];
		await quiet({ sections: list });
	}
</script>

<svelte:head><title>{bank?.title || 'Vidensbank'}</title></svelte:head>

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
				<PageHeader eyebrow="Vidensbank" eyebrowHref="/work/vidensbank">
					{#snippet heading()}
						<Editable inline format="plain" value={bank.title ?? ''} placeholder="Titel" onsave={(title) => write({ title })} />
					{/snippet}
				</PageHeader>
				<Editable value={bank.intro ?? ''} placeholder="Indledning …" class="w-prose w-intro" onsave={(intro) => write({ intro })} />

				{#each sections as section, index (section.id)}
					<section class="w-doc-section" id="s-{section.id}">
						<header class="w-doc-section-head">
							<h2><Editable inline format="plain" value={section.title} placeholder="Overskrift" onsave={(title) => saveSection(section.id, { title })} /></h2>
							<div class="w-tools">
								<button type="button" class="w-icon" aria-label="Flyt op" disabled={index === 0 || busy} onclick={() => move(index, -1)}>↑</button>
								<button type="button" class="w-icon" aria-label="Flyt ned" disabled={index === sections.length - 1 || busy} onclick={() => move(index, 1)}>↓</button>
								<button type="button" class="w-icon" aria-label="Slet sektion" disabled={busy} onclick={() => remove(section)}>×</button>
							</div>
						</header>
						<Editable value={section.body} placeholder="Skriv …" class="w-prose" onsave={(body) => saveSection(section.id, { body })} />
					</section>
				{/each}

				<div class="w-actions w-doc-end">
					<button type="button" class="w-btn" disabled={busy} onclick={addSection}>Ny sektion</button>
				</div>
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
