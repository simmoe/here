<script lang="ts">
	import { authState } from '$lib/auth.svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
	import { deleteObject, ref, uploadBytes } from 'firebase/storage';
	import { getDb } from '$lib/firebase/client';
	import { Editable } from '@simmoe/svelte-cms';
	import { newSectionId, type Section } from '$lib/vidensbank.svelte';
	import { CARDS, STATUSES, cardStorage, ideer, prepareImage, type CardImage, type Tags } from '$lib/ideer.svelte';
	import IdeaImage from '$lib/IdeaImage.svelte';
	import PageHeader from '$lib/work/PageHeader.svelte';
	import Empty from '$lib/work/Empty.svelte';
	import StatusDot from '$lib/work/Status.svelte';

	const id = $derived(page.params.id ?? '');
	const card = $derived(ideer.card(id));
	const sections = $derived(card?.sections ?? []);
	const images = $derived(card?.images ?? []);

	let newFag = $state('');
	let newTek = $state('');
	let status = $state('');
	let busy = $state(false);

	// Wait for the owner's login before reading: an early read is denied and not retried.
	$effect(() => {
		if (authState.isOwner) ideer.listen();
	});

	/** Saves fields on the card. Throws on failure, so an open editor keeps the text and shows the error. */
	async function write(data: Record<string, unknown>) {
		busy = true;
		status = '';
		try {
			await updateDoc(doc(getDb(), CARDS, id), { ...data, updatedAt: serverTimestamp() });
		} catch (error) {
			console.error(error);
			status = 'Kunne ikke gemme.';
			throw new Error('Kunne ikke gemme.');
		} finally {
			busy = false;
		}
	}

	/** For controls that save on change: the error is shown in the status line. */
	const quiet = (data: Record<string, unknown>) =>
		write(data).then(
			() => true,
			() => false
		);

	function setTags(patch: Partial<Tags>) {
		return quiet({ tags: { ...(card?.tags ?? {}), ...patch } });
	}

	function addTag(event: KeyboardEvent, kind: 'fag' | 'teknologi') {
		if (event.key !== 'Enter' && event.key !== ',') return;
		event.preventDefault();
		const input = kind === 'fag' ? newFag : newTek;
		const tag = input.trim();
		const list = card?.tags?.[kind] ?? [];
		if (kind === 'fag') newFag = '';
		else newTek = '';
		if (!tag || list.some((item) => item.toLowerCase() === tag.toLowerCase())) return;
		void setTags({ [kind]: [...list, tag] });
	}

	function removeTag(kind: 'fag' | 'teknologi', tag: string) {
		void setTags({ [kind]: (card?.tags?.[kind] ?? []).filter((item) => item !== tag) });
	}

	function saveSection(sectionId: string, patch: Partial<Section>) {
		return write({ sections: sections.map((item) => (item.id === sectionId ? { ...item, ...patch } : item)) });
	}

	async function addSection() {
		const next: Section = { id: newSectionId(), title: '', body: '' };
		if (await quiet({ sections: [...sections, next] })) {
			requestAnimationFrame(() => document.getElementById(`s-${next.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
		}
	}

	async function removeSection(section: Section) {
		if ((section.title || section.body) && !confirm(`Slet sektionen «${section.title || 'uden titel'}»?`)) return;
		await quiet({ sections: sections.filter((item) => item.id !== section.id) });
	}

	function swap<T>(list: T[], index: number, step: number) {
		const target = index + step;
		if (target < 0 || target >= list.length) return null;
		const next = [...list];
		[next[index], next[target]] = [next[target], next[index]];
		return next;
	}

	async function moveSection(index: number, step: number) {
		const list = swap(sections, index, step);
		if (list) await quiet({ sections: list });
	}

	function safeName(name: string, type: string) {
		const base = name.toLowerCase().replace(/\.[^.]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'billede';
		const ext = type === 'image/svg+xml' ? 'svg' : type === 'image/jpeg' ? 'jpg' : type.replace('image/', '') || 'bin';
		return `${Date.now().toString(36)}-${base.slice(0, 60)}.${ext}`;
	}

	async function upload(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const files = [...(input.files ?? [])];
		input.value = '';
		if (!files.length) return;
		busy = true;
		status = '';
		const added: CardImage[] = [];
		try {
			for (const file of files) {
				status = `Uploader ${added.length + 1} af ${files.length} …`;
				const blob = await prepareImage(file);
				const type = blob.type || (/\.svg$/i.test(file.name) ? 'image/svg+xml' : '');
				if (!type.startsWith('image/')) throw new Error(`«${file.name}» er ikke et billede.`);
				const path = `${CARDS}/${id}/${safeName(file.name, type)}`;
				await uploadBytes(ref(cardStorage(), path), blob, { contentType: type });
				added.push({ path, caption: '' });
			}
			busy = false;
			if (await quiet({ images: [...images, ...added] })) status = '';
		} catch (error) {
			console.error(error);
			status = error instanceof Error && error.message.includes('»') ? error.message : 'Upload fejlede.';
			if (added.length) await quiet({ images: [...images, ...added] });
		} finally {
			busy = false;
		}
	}

	function saveCaption(path: string, caption: string) {
		return write({ images: images.map((image) => (image.path === path ? { ...image, caption } : image)) });
	}

	async function moveImage(index: number, step: number) {
		const list = swap(images, index, step);
		if (list) await quiet({ images: list });
	}

	async function removeImage(image: CardImage) {
		if (!confirm('Slet billedet?')) return;
		if (!(await quiet({ images: images.filter((item) => item.path !== image.path) }))) return;
		try {
			await deleteObject(ref(cardStorage(), image.path));
		} catch (error) {
			console.error(error);
		}
	}

	async function removeCard() {
		if (!card || !confirm(`Slet kortet «${card.title || id}» med billeder?`)) return;
		busy = true;
		try {
			for (const image of images) await deleteObject(ref(cardStorage(), image.path)).catch(console.error);
			await deleteDoc(doc(getDb(), CARDS, id));
			await goto('/work/ideer');
		} catch (error) {
			console.error(error);
			status = 'Kunne ikke slette kortet.';
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head><title>{card?.title || 'Idé'}</title></svelte:head>

{#snippet tagRow(kind: 'fag' | 'teknologi', label: string)}
	<div>
		<dt>{label}</dt>
		<dd class="w-tag-edit">
			{#each card?.tags?.[kind] ?? [] as tag}
				<button type="button" class="w-chip on" disabled={busy} onclick={() => removeTag(kind, tag)} aria-label="Fjern {tag}">{tag} <span aria-hidden="true">×</span></button>
			{/each}
			{#if kind === 'fag'}
				<input class="w-inline w-tag-add" bind:value={newFag} onkeydown={(event) => addTag(event, 'fag')} placeholder="Tilføj" aria-label="Tilføj fag" />
			{:else}
				<input class="w-inline w-tag-add" bind:value={newTek} onkeydown={(event) => addTag(event, 'teknologi')} placeholder="Tilføj" aria-label="Tilføj teknologi" />
			{/if}
		</dd>
	</div>
{/snippet}

<div class="w-page w-page-wide">
	{#if ideer.error}
		<p class="w-note">{ideer.error}</p>
	{:else if !ideer.ready}
		<p class="w-note">Henter …</p>
	{:else if !card}
		<PageHeader eyebrow="Idéer" eyebrowHref="/work/ideer" title="Kortet findes ikke" />
	{:else}
		<div class="w-doc w-doc-idea">
			<div class="w-doc-head">
				<PageHeader eyebrow="Idéer" eyebrowHref="/work/ideer">
					{#snippet heading()}
						<Editable inline format="plain" value={card.title ?? ''} placeholder="Titel" onsave={(title) => write({ title })} />
					{/snippet}
					{#snippet ledeContent()}
						<Editable format="plain" value={card.summary ?? ''} placeholder="Resumé på 1–2 linjer" onsave={(summary) => write({ summary })} />
					{/snippet}
				</PageHeader>
			</div>

			<aside class="w-aside">
				<div class="w-facts">
					<div class="w-facts-head"><p class="w-eyebrow">Om kortet</p></div>
					<dl>
						<div>
							<dt>Status</dt>
							<dd class="w-pick-row">
								{#each STATUSES as option}
									<button type="button" class="w-pick" class:on={card.tags?.status === option} aria-pressed={card.tags?.status === option} disabled={busy} onclick={() => setTags({ status: option })}
										><StatusDot value={option} /></button
									>
								{/each}
							</dd>
						</div>
						{@render tagRow('fag', 'Fag')}
						{@render tagRow('teknologi', 'Teknologi')}
						<div>
							<dt>Moduler</dt>
							<dd><input class="w-inline" value={card.tags?.moduler ?? ''} placeholder="fx 4–6" aria-label="Moduler" onchange={(e) => setTags({ moduler: e.currentTarget.value.trim() })} /></dd>
						</div>
						<div>
							<dt>Niveau</dt>
							<dd><input class="w-inline" value={card.tags?.niveau ?? ''} placeholder="fx 1.g" aria-label="Niveau" onchange={(e) => setTags({ niveau: e.currentTarget.value.trim() })} /></dd>
						</div>
					</dl>
				</div>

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
			</aside>

			<article class="w-doc-main">
				<section class="w-gallery">
					<header class="w-doc-section-head w-gallery-head">
						<p class="w-eyebrow">Billeder</p>
						<div class="w-tools w-tools-on">
							<label class="w-quiet w-file">
								Tilføj
								<input type="file" accept="image/*,.svg" multiple onchange={upload} disabled={busy} />
							</label>
						</div>
					</header>
					{#if images.length}
						<div class="w-figures" class:single={images.length === 1}>
							{#each images as image, index (image.path)}
								<figure class:w-hero={index === 0}>
									<div class="w-figure-frame"><IdeaImage path={image.path} alt={image.caption ?? ''} /></div>
									<div class="w-tools w-figure-tools">
										<button type="button" class="w-icon" aria-label="Flyt frem" disabled={index === 0 || busy} onclick={() => moveImage(index, -1)}>↑</button>
										<button type="button" class="w-icon" aria-label="Flyt tilbage" disabled={index === images.length - 1 || busy} onclick={() => moveImage(index, 1)}>↓</button>
										<button type="button" class="w-icon" aria-label="Slet billedet" disabled={busy} onclick={() => removeImage(image)}>×</button>
									</div>
									<figcaption>
										<Editable inline format="plain" value={image.caption ?? ''} placeholder="Billedtekst" onsave={(caption) => saveCaption(image.path, caption)} />
									</figcaption>
								</figure>
							{/each}
						</div>
					{:else}
						<Empty text="Ingen billeder endnu." />
					{/if}
				</section>

				{#each sections as section, index (section.id)}
					<section class="w-doc-section" id="s-{section.id}">
						<header class="w-doc-section-head">
							<h2><Editable inline format="plain" value={section.title} placeholder="Overskrift" onsave={(title) => saveSection(section.id, { title })} /></h2>
							<div class="w-tools">
								<button type="button" class="w-icon" aria-label="Flyt op" disabled={index === 0 || busy} onclick={() => moveSection(index, -1)}>↑</button>
								<button type="button" class="w-icon" aria-label="Flyt ned" disabled={index === sections.length - 1 || busy} onclick={() => moveSection(index, 1)}>↓</button>
								<button type="button" class="w-icon" aria-label="Slet sektion" disabled={busy} onclick={() => removeSection(section)}>×</button>
							</div>
						</header>
						<Editable value={section.body} placeholder="Skriv …" class="w-prose" onsave={(body) => saveSection(section.id, { body })} />
					</section>
				{/each}

				<div class="w-actions w-doc-end">
					<button type="button" class="w-btn" disabled={busy} onclick={addSection}>Ny sektion</button>
					<button type="button" class="w-quiet w-push" disabled={busy} onclick={removeCard}>Slet kort</button>
				</div>
				<p class="w-note">{status}</p>
			</article>
		</div>
	{/if}
</div>
