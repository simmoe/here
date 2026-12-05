<script lang="ts">
	import { authState } from '$lib/auth.svelte';
	import { goto } from '$app/navigation';
	import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
	import { getDb } from '$lib/firebase/client';
	import { BANKS, slugify, vidensbank } from '$lib/vidensbank.svelte';

	let title = $state('');
	let status = $state('');

	// Wait for the owner's login before reading: an early read is denied and not retried.
	$effect(() => {
		if (authState.isOwner) vidensbank.listen();
	});

	async function create(event: SubmitEvent) {
		event.preventDefault();
		const name = title.trim();
		const id = slugify(name);
		if (!id) return;
		if (vidensbank.bank(id)) {
			status = 'Der findes allerede en bank med det navn.';
			return;
		}
		try {
			await setDoc(doc(getDb(), BANKS, id), {
				title: name,
				intro: '',
				order: vidensbank.banks.length + 1,
				sections: [],
				updatedAt: serverTimestamp()
			});
			title = '';
			await goto('/work/vidensbank/' + id);
		} catch (error) {
			console.error(error);
			status = 'Kunne ikke oprette banken.';
		}
	}
</script>

<h2>Vidensbank</h2>
{#if vidensbank.error}
	<p class="status">{vidensbank.error}</p>
{:else if !vidensbank.ready}
	<p class="status">Henter …</p>
{:else}
	<ul class="work-list">
		{#each vidensbank.banks as bank}
			<li>
				<a href="/work/vidensbank/{bank.id}">
					<span>{bank.title || bank.id}</span>
					<span class="meta">{bank.sections?.length ?? 0} sektioner</span>
				</a>
			</li>
		{:else}
			<li class="meta">Ingen banker endnu.</li>
		{/each}
	</ul>
	<form class="work-form" onsubmit={create}>
		<label>Ny bank <input bind:value={title} placeholder="Navn" required /></label>
		<div class="row"><button type="submit">Opret</button></div>
		<p class="status">{status}</p>
	</form>
{/if}
