<script lang="ts">
	import { addDoc, collection, deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
	import { getDb } from '$lib/firebase/client';
	import { workData } from '$lib/work.svelte';
	import PageHeader from '$lib/work/PageHeader.svelte';

	let noteId = $state('');
	let title = $state('');
	let body = $state('');

	async function save(event: SubmitEvent) {
		event.preventDefault();
		const data = { title: title.trim(), body: body.trim(), updatedAt: serverTimestamp() };
		if (noteId) await updateDoc(doc(getDb(), 'here_private_notes', noteId), data);
		else await addDoc(collection(getDb(), 'here_private_notes'), data);
		noteId = '';
		title = '';
		body = '';
	}
</script>

<svelte:head><title>Noter</title></svelte:head>

<div class="w-page">
	<PageHeader eyebrow="Arbejde" title="Noter" />
	<form class="w-editor w-section" onsubmit={save}>
		<input class="w-field w-field-heading" bind:value={title} placeholder="Titel" aria-label="Titel" required />
		<textarea class="w-area" bind:value={body} rows="5" placeholder="Note" aria-label="Note" required></textarea>
		<div class="w-actions">
			<button type="submit" class="w-btn primary">Gem note</button>
			{#if noteId}
				<button type="button" class="w-link" onclick={() => { noteId = ''; title = ''; body = ''; }}>Annuller</button>
			{/if}
		</div>
	</form>
	{#each workData.notes.filter((note) => note.kind !== 'task' && note.kind !== 'entry') as note}
		<section class="w-doc-section">
			<header class="w-doc-section-head">
				<h2>{note.title || 'Uden titel'}</h2>
				<div class="w-tools">
					<button type="button" class="w-quiet" onclick={() => { noteId = note.id; title = note.title || ''; body = note.body || ''; }}>Ret</button>
					<button type="button" class="w-quiet" onclick={() => deleteDoc(doc(getDb(), 'here_private_notes', note.id))}>Slet</button>
				</div>
			</header>
			<p class="w-prose">{note.body}</p>
		</section>
	{/each}
</div>
