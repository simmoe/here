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
	import PageHeader from '$lib/work/PageHeader.svelte';
	import Empty from '$lib/work/Empty.svelte';
	import StatusDot from '$lib/work/Status.svelte';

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

<svelte:head><title>{card?.title || 'Idé'}</title></svelte:head>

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

{#snippet tagChips(list: string[], remove: (tag: string) => void)}
	{#each list as tag}
		<button type="button" class="w-chip on" onclick={() => remove(tag)} aria-label="Fjern {tag}">{tag} <span aria-hidden="true">×</span></button>
	{/each}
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
				{#if editing === 'head'}
					<a class="w-eyebrow w-eyebrow-link" href="/work/ideer">Idéer</a>
					<form class="w-editor w-editor-head" onsubmit={saveHead}>
						<input class="w-field w-field-title" bind:value={draftTitle} aria-label="Titel" placeholder="Titel" required />
						<textarea class="w-area w-area-lede" bind:value={draftBody} rows="3" placeholder="Resumé på 1–2 linjer" aria-label="Resumé"></textarea>
						<div class="w-actions">
							<button type="submit" class="w-btn primary" disabled={busy}>Gem</button>
							<button type="button" class="w-link" onclick={close}>Annuller</button>
						</div>
					</form>
				{:else}
					<PageHeader eyebrow="Idéer" eyebrowHref="/work/ideer" title={card.title || 'Uden titel'} lede={card.summary}>
						{#snippet actions()}
							<button type="button" class="w-quiet" onclick={() => open('head', card.title, card.summary)}>Ret</button>
						{/snippet}
					</PageHeader>
				{/if}
			</div>

			<aside class="w-aside">
				{#if editing === 'tags'}
					<form class="w-editor w-tag-form" onsubmit={saveTags}>
						<p class="w-eyebrow">Om kortet</p>
						<div class="w-fieldset">
							<span class="w-field-label">Fag</span>
							<div class="w-chips">
								{@render tagChips(draftFag, (tag) => (draftFag = draftFag.filter((item) => item !== tag)))}
							</div>
							<input class="w-field" bind:value={newFag} onkeydown={(event) => tagKey(event, 'fag')} placeholder="Tilføj, Enter" aria-label="Tilføj fag" />
						</div>
						<div class="w-fieldset">
							<span class="w-field-label">Teknologi</span>
							<div class="w-chips">
								{@render tagChips(draftTek, (tag) => (draftTek = draftTek.filter((item) => item !== tag)))}
							</div>
							<input class="w-field" bind:value={newTek} onkeydown={(event) => tagKey(event, 'tek')} placeholder="Tilføj, Enter" aria-label="Tilføj teknologi" />
						</div>
						<label class="w-fieldset"><span class="w-field-label">Moduler</span><input class="w-field" bind:value={draftModuler} placeholder="fx 4–6" /></label>
						<label class="w-fieldset"><span class="w-field-label">Niveau</span><input class="w-field" bind:value={draftNiveau} placeholder="fx 1.g" /></label>
						<label class="w-fieldset">
							<span class="w-field-label">Status</span>
							<select class="w-field" bind:value={draftStatus}>
								{#each STATUSES as option}<option value={option}>{option}</option>{/each}
							</select>
						</label>
						<div class="w-actions">
							<button type="submit" class="w-btn primary" disabled={busy}>Gem</button>
							<button type="button" class="w-link" onclick={close}>Annuller</button>
						</div>
					</form>
				{:else}
					<div class="w-facts">
						<div class="w-facts-head">
							<p class="w-eyebrow">Om kortet</p>
							<button type="button" class="w-quiet" onclick={openTags}>Ret</button>
						</div>
						<dl>
							<div><dt>Status</dt><dd>{#if card.tags?.status}<StatusDot value={card.tags.status} />{:else}–{/if}</dd></div>
							<div><dt>Fag</dt><dd>{card.tags?.fag?.join(' · ') || '–'}</dd></div>
							<div><dt>Teknologi</dt><dd>{card.tags?.teknologi?.join(' · ') || '–'}</dd></div>
							<div><dt>Moduler</dt><dd>{card.tags?.moduler || '–'}</dd></div>
							<div><dt>Niveau</dt><dd>{card.tags?.niveau || '–'}</dd></div>
						</dl>
					</div>
				{/if}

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
							{#if images.length && editing !== 'images'}
								<button type="button" class="w-quiet" onclick={openImages}>Ret</button>
							{/if}
						</div>
					</header>
					{#if editing === 'images'}
						<form class="w-editor" onsubmit={saveCaptions}>
							{#each images as image, index (image.path)}
								<div class="w-image-edit">
									<span class="w-image-edit-thumb"><IdeaImage path={image.path} /></span>
									<div class="w-image-edit-body">
										<input class="w-field" bind:value={captions[image.path]} placeholder="Billedtekst" aria-label="Billedtekst" />
										<div class="w-tools w-tools-on">
											<button type="button" class="w-icon" aria-label="Flyt op" disabled={index === 0 || busy} onclick={() => moveImage(index, -1)}>↑</button>
											<button type="button" class="w-icon" aria-label="Flyt ned" disabled={index === images.length - 1 || busy} onclick={() => moveImage(index, 1)}>↓</button>
											<button type="button" class="w-quiet" disabled={busy} onclick={() => removeImage(image)}>Slet</button>
										</div>
									</div>
								</div>
							{/each}
							<div class="w-actions">
								<button type="submit" class="w-btn primary" disabled={busy}>Gem billedtekster</button>
								<button type="button" class="w-link" onclick={close}>Luk</button>
							</div>
						</form>
					{:else if images.length}
						<div class="w-figures" class:single={images.length === 1}>
							{#each images as image, index (image.path)}
								<figure class:w-hero={index === 0}>
									<div class="w-figure-frame"><IdeaImage path={image.path} alt={image.caption ?? ''} /></div>
									{#if image.caption}<figcaption>{image.caption}</figcaption>{/if}
								</figure>
							{/each}
						</div>
					{:else}
						<Empty text="Ingen billeder endnu." />
					{/if}
				</section>

				{#each sections as section, index (section.id)}
					<section class="w-doc-section" id="s-{section.id}">
						{#if editing === section.id}
							{@render sectionForm('Gem', 14, () => removeSection(section))}
						{:else}
							<header class="w-doc-section-head">
								<h2>{section.title || 'Uden titel'}</h2>
								<div class="w-tools">
									<button type="button" class="w-quiet" onclick={() => open(section.id, section.title, section.body)}>Ret</button>
									<button type="button" class="w-icon" aria-label="Flyt op" disabled={index === 0 || busy} onclick={() => moveSection(index, -1)}>↑</button>
									<button type="button" class="w-icon" aria-label="Flyt ned" disabled={index === sections.length - 1 || busy} onclick={() => moveSection(index, 1)}>↓</button>
								</div>
							</header>
							<div class="w-prose">{@html renderMarkdown(section.body)}</div>
						{/if}
					</section>
				{/each}

				{#if editing === 'new'}
					<section class="w-doc-section">{@render sectionForm('Tilføj', 10)}</section>
				{:else}
					<div class="w-actions w-doc-end">
						<button type="button" class="w-btn" onclick={() => open('new')}>Ny sektion</button>
						<button type="button" class="w-quiet w-push" disabled={busy} onclick={removeCard}>Slet kort</button>
					</div>
				{/if}
				<p class="w-note">{status}</p>
			</article>
		</div>
	{/if}
</div>
