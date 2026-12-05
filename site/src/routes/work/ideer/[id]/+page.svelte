<script lang="ts">
	import { authState } from '$lib/auth.svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
	import { deleteObject, ref, uploadBytes } from 'firebase/storage';
	import { getDb } from '$lib/firebase/client';
	import { newSectionId, renderMarkdown, type Section } from '$lib/vidensbank.svelte';
	import { CARDS, STATUSES, cardStorage, ideer, prepareImage, type CardImage, type Status } from '$lib/ideer.svelte';
	import IdeaImage from '$lib/IdeaImage.svelte';

	const id = $derived(page.params.id ?? '');
	const card = $derived(ideer.card(id));
	const sections = $derived(card?.sections ?? []);
	const images = $derived(card?.images ?? []);

	/** '' = nothing open, 'head', 'tags', 'images', a section id, or 'new'. */
	let editing = $state(page.url.searchParams.get('ny') ? 'head' : '');
	let draftTitle = $state('');
	let draftBody = $state('');
	let draftFag = $state<string[]>([]);
	let draftTek = $state<string[]>([]);
	let draftModuler = $state('');
	let draftNiveau = $state('');
	let draftStatus = $state<Status>('idé');
	let newFag = $state('');
	let newTek = $state('');
	let captions = $state<Record<string, string>>({});
	let status = $state('');
	let busy = $state(false);
	let seededNew = false;

	// Wait for the owner's login before reading: an early read is denied and not retried.
	$effect(() => {
		if (authState.isOwner) ideer.listen();
	});

	// A card opened with ?ny=1 starts with the title form filled in.
	$effect(() => {
		if (card && editing === 'head' && !seededNew) {
			seededNew = true;
			draftTitle = card.title ?? '';
			draftBody = card.summary ?? '';
		}
	});

	function open(key: string, title = '', body = '') {
		editing = key;
		draftTitle = title;
		draftBody = body;
		status = '';
	}

	function openTags() {
		const tags = card?.tags ?? {};
		draftFag = [...(tags.fag ?? [])];
		draftTek = [...(tags.teknologi ?? [])];
		draftModuler = tags.moduler ?? '';
		draftNiveau = tags.niveau ?? '';
		draftStatus = tags.status ?? 'idé';
		newFag = '';
		newTek = '';
		open('tags');
	}

	function openImages() {
		captions = Object.fromEntries(images.map((image) => [image.path, image.caption ?? '']));
		open('images');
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
			await updateDoc(doc(getDb(), CARDS, id), { ...data, updatedAt: serverTimestamp() });
			return true;
		} catch (error) {
			console.error(error);
			status = 'Kunne ikke gemme. Teksten står stadig i feltet.';
			return false;
		} finally {
			busy = false;
		}
	}

	async function saveHead(event: SubmitEvent) {
		event.preventDefault();
		if (await write({ title: draftTitle.trim() || card?.title || id, summary: draftBody.trim() })) close();
	}

	function addTag(list: string[], value: string) {
		const tag = value.trim();
		return tag && !list.some((item) => item.toLowerCase() === tag.toLowerCase()) ? [...list, tag] : list;
	}

	function tagKey(event: KeyboardEvent, kind: 'fag' | 'tek') {
		if (event.key !== 'Enter' && event.key !== ',') return;
		event.preventDefault();
		if (kind === 'fag') {
			draftFag = addTag(draftFag, newFag);
			newFag = '';
		} else {
			draftTek = addTag(draftTek, newTek);
			newTek = '';
		}
	}

	async function saveTags(event: SubmitEvent) {
		event.preventDefault();
		const tags = {
			fag: addTag(draftFag, newFag),
			teknologi: addTag(draftTek, newTek),
			moduler: draftModuler.trim(),
			niveau: draftNiveau.trim(),
			status: draftStatus
		};
		if (await write({ tags })) close();
	}

	async function saveSection(event: SubmitEvent) {
		event.preventDefault();
		const next: Section = { id: editing === 'new' ? newSectionId() : editing, title: draftTitle.trim(), body: draftBody.trimEnd() };
		const list = editing === 'new' ? [...sections, next] : sections.map((item) => (item.id === editing ? next : item));
		if (await write({ sections: list })) close();
	}

	async function removeSection(section: Section) {
		if (!confirm(`Slet sektionen «${section.title || 'uden titel'}»?`)) return;
		if (await write({ sections: sections.filter((item) => item.id !== section.id) })) close();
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
		if (list) await write({ sections: list });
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
			if (await write({ images: [...images, ...added] })) status = '';
		} catch (error) {
			console.error(error);
			status = error instanceof Error && error.message.includes('»') ? error.message : 'Upload fejlede.';
			if (added.length) await write({ images: [...images, ...added] });
		} finally {
			busy = false;
		}
	}

	async function saveCaptions(event: SubmitEvent) {
		event.preventDefault();
		const list = images.map((image) => ({ path: image.path, caption: (captions[image.path] ?? image.caption ?? '').trim() }));
		if (await write({ images: list })) close();
	}

	async function moveImage(index: number, step: number) {
		const list = swap(
			images.map((image) => ({ ...image, caption: captions[image.path] ?? image.caption ?? '' })),
			index,
			step
		);
		if (list) await write({ images: list });
	}

	async function removeImage(image: CardImage) {
		if (!confirm('Slet billedet?')) return;
		if (!(await write({ images: images.filter((item) => item.path !== image.path) }))) return;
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

<p class="crumb"><a href="/work/ideer">Idéer</a></p>

{#if ideer.error}
	<p class="status">{ideer.error}</p>
{:else if !ideer.ready}
	<p class="status">Henter …</p>
{:else if !card}
	<p class="status">Kortet findes ikke.</p>
{:else}
	<article class="vb idea">
		{#if editing === 'head'}
			<form class="work-form" onsubmit={saveHead}>
				<label>Titel <input bind:value={draftTitle} required /></label>
				<label>Resumé (1–2 linjer) <textarea bind:value={draftBody} rows="3"></textarea></label>
				<div class="row">
					<button type="submit" disabled={busy}>Gem</button>
					<button type="button" class="secondary" onclick={close}>Annuller</button>
				</div>
			</form>
		{:else}
			<header class="vb-head">
				<h2>{card.title || 'Uden titel'}</h2>
				<button type="button" class="secondary" onclick={() => open('head', card.title, card.summary)}>Ret</button>
			</header>
			{#if card.summary}<p class="idea-summary">{card.summary}</p>{/if}
		{/if}

		{#if editing === 'tags'}
			<form class="work-form idea-tag-form" onsubmit={saveTags}>
				<div class="idea-tag-edit">
					<span class="idea-chips-label">Fag</span>
					{#each draftFag as tag}
						<button type="button" class="chip on" onclick={() => (draftFag = draftFag.filter((item) => item !== tag))} aria-label="Fjern {tag}">{tag} ×</button>
					{/each}
					<input bind:value={newFag} onkeydown={(event) => tagKey(event, 'fag')} placeholder="Tilføj, Enter" />
				</div>
				<div class="idea-tag-edit">
					<span class="idea-chips-label">Teknologi</span>
					{#each draftTek as tag}
						<button type="button" class="chip on" onclick={() => (draftTek = draftTek.filter((item) => item !== tag))} aria-label="Fjern {tag}">{tag} ×</button>
					{/each}
					<input bind:value={newTek} onkeydown={(event) => tagKey(event, 'tek')} placeholder="Tilføj, Enter" />
				</div>
				<div class="idea-tag-row">
					<label>Moduler <input bind:value={draftModuler} placeholder="fx 4–6" /></label>
					<label>Niveau <input bind:value={draftNiveau} placeholder="fx 1.g" /></label>
					<label
						>Status
						<select bind:value={draftStatus}>
							{#each STATUSES as option}<option value={option}>{option}</option>{/each}
						</select>
					</label>
				</div>
				<div class="row">
					<button type="submit" disabled={busy}>Gem</button>
					<button type="button" class="secondary" onclick={close}>Annuller</button>
				</div>
			</form>
		{:else}
			<div class="idea-tags idea-tags-head">
				{#if card.tags?.status}<span class="tag status-{card.tags.status}">{card.tags.status}</span>{/if}
				{#each card.tags?.fag ?? [] as tag}<span class="tag">{tag}</span>{/each}
				{#each card.tags?.teknologi ?? [] as tag}<span class="tag">{tag}</span>{/each}
				{#if card.tags?.moduler}<span class="tag plain">{card.tags.moduler} moduler</span>{/if}
				{#if card.tags?.niveau}<span class="tag plain">{card.tags.niveau}</span>{/if}
				<button type="button" class="tlink" onclick={openTags}>Ret tags</button>
			</div>
		{/if}

		<section class="vb-section idea-images">
			<header class="vb-head">
				<h3>Billeder</h3>
				<div class="row">
					<label class="file">
						Tilføj billede
						<input type="file" accept="image/*,.svg" multiple onchange={upload} disabled={busy} />
					</label>
					{#if images.length && editing !== 'images'}
						<button type="button" class="tlink" onclick={openImages}>Ret</button>
					{/if}
				</div>
			</header>
			{#if editing === 'images'}
				<form class="work-form" onsubmit={saveCaptions}>
					{#each images as image, index (image.path)}
						<div class="idea-image-edit">
							<IdeaImage path={image.path} class="idea-thumb small" />
							<div>
								<label>Billedtekst <input bind:value={captions[image.path]} /></label>
								<div class="row">
									<button type="button" class="secondary" aria-label="Flyt op" disabled={index === 0 || busy} onclick={() => moveImage(index, -1)}>↑</button>
									<button type="button" class="secondary" aria-label="Flyt ned" disabled={index === images.length - 1 || busy} onclick={() => moveImage(index, 1)}>↓</button>
									<button type="button" class="secondary" disabled={busy} onclick={() => removeImage(image)}>Slet</button>
								</div>
							</div>
						</div>
					{/each}
					<div class="row">
						<button type="submit" disabled={busy}>Gem billedtekster</button>
						<button type="button" class="secondary" onclick={close}>Luk</button>
					</div>
				</form>
			{:else if images.length}
				{#each images as image (image.path)}
					<figure class="idea-figure">
						<IdeaImage path={image.path} alt={image.caption ?? ''} />
						{#if image.caption}<figcaption>{image.caption}</figcaption>{/if}
					</figure>
				{/each}
			{:else}
				<p class="meta">Ingen billeder.</p>
			{/if}
		</section>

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
							<button type="button" class="secondary" onclick={() => removeSection(section)}>Slet</button>
						</div>
					</form>
				{:else}
					<header class="vb-head">
						<h3>{section.title || 'Uden titel'}</h3>
						<div class="row">
							<button type="button" class="secondary" onclick={() => open(section.id, section.title, section.body)}>Ret</button>
							<button type="button" class="secondary" aria-label="Flyt op" disabled={index === 0 || busy} onclick={() => moveSection(index, -1)}>↑</button>
							<button type="button" class="secondary" aria-label="Flyt ned" disabled={index === sections.length - 1 || busy} onclick={() => moveSection(index, 1)}>↓</button>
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
			<div class="row vb-add">
				<button type="button" onclick={() => open('new')}>Ny sektion</button>
				<button type="button" class="secondary" disabled={busy} onclick={removeCard}>Slet kort</button>
			</div>
		{/if}
		<p class="status">{status}</p>
	</article>
{/if}
