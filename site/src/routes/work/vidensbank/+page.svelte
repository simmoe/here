<script lang="ts">
	import { authState } from '$lib/auth.svelte';
	import { goto } from '$app/navigation';
	import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
	import { getDb } from '$lib/firebase/client';
	import { BANKS, slugify, vidensbank } from '$lib/vidensbank.svelte';
	import PageHeader from '$lib/work/PageHeader.svelte';
	import Empty from '$lib/work/Empty.svelte';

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

<svelte:head><title>Vidensbank</title></svelte:head>

<div class="w-page">
	<PageHeader eyebrow="Samlinger" title="Vidensbank" />

	{#if vidensbank.error}
		<p class="w-note">{vidensbank.error}</p>
	{:else if !vidensbank.ready}
		<p class="w-note">Henter …</p>
	{:else}
		<section class="w-section">
			<p class="w-eyebrow">Banker</p>
			{#if vidensbank.banks.length}
				<ul class="w-rows">
					{#each vidensbank.banks as bank, index}
						<li>
							<a href="/work/vidensbank/{bank.id}">
								<span class="w-num">{index + 1}</span>
								<span class="w-row-title">{bank.title || bank.id}</span>
								<span class="w-meta">{bank.sections?.length ?? 0} sektioner</span>
							</a>
						</li>
					{/each}
				</ul>
			{:else}
				<Empty text="Ingen banker endnu." />
			{/if}
		</section>

		<form class="w-inline-form" onsubmit={create}>
			<input class="w-field" bind:value={title} placeholder="Ny bank" aria-label="Navn på ny bank" required />
			<button type="submit" class="w-link">Opret</button>
		</form>
		<p class="w-note">{status}</p>
	{/if}
</div>
