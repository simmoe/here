<script lang="ts">
	import { addDoc, collection, deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
	import { Editable } from '@simmoe/svelte-cms';
	import { getDb } from '$lib/firebase/client';
	import { workData } from '$lib/work.svelte';
	import PageHeader from '$lib/work/PageHeader.svelte';

	const NOTES = 'here_private_notes';

	let title = $state('');
	let body = $state('');

	async function add(event: SubmitEvent) {
		event.preventDefault();
		await addDoc(collection(getDb(), NOTES), { title: title.trim(), body: body.trim(), updatedAt: serverTimestamp() });
		title = '';
		body = '';
	}

	function save(noteId: string, data: Record<string, string>) {
		return updateDoc(doc(getDb(), NOTES, noteId), { ...data, updatedAt: serverTimestamp() });
	}

	function remove(noteId: string, noteTitle = '') {
		if (confirm(`Slet noten «${noteTitle || 'uden titel'}»?`)) void deleteDoc(doc(getDb(), NOTES, noteId));
	}
</script>

<svelte:head><title>Noter</title></svelte:head>

<div class="w-page">
	<PageHeader eyebrow="Arbejde" title="Noter" />
	<form class="w-editor w-section" onsubmit={add}>
		<input class="w-field w-field-heading" bind:value={title} placeholder="Titel" aria-label="Titel" required />
		<textarea class="w-area" bind:value={body} rows="5" placeholder="Note" aria-label="Note" required></textarea>
		<div class="w-actions"><button type="submit" class="w-btn primary">Gem note</button></div>
	</form>
	{#each workData.notes.filter((note) => note.kind !== 'task' && note.kind !== 'entry') as note (note.id)}
		<section class="w-doc-section">
			<header class="w-doc-section-head">
				<h2><Editable inline format="plain" value={note.title ?? ''} placeholder="Uden titel" onsave={(text) => save(note.id, { title: text })} /></h2>
				<div class="w-tools">
					<button type="button" class="w-icon" aria-label="Slet note" onclick={() => remove(note.id, note.title)}>×</button>
				</div>
			</header>
			<Editable format="plain" value={note.body ?? ''} placeholder="Note" class="w-prose" onsave={(text) => save(note.id, { body: text })} />
		</section>
	{/each}
</div>
