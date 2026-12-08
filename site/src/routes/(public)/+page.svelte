<script lang="ts">
	import FrontParticles from '$lib/FrontParticles.svelte';
	import { Editable } from '@simmoe/svelte-cms';
	import { publicData } from '$lib/public.svelte';
	import { saveField } from '$lib/edit';

	const front = $derived(publicData.sitemeta.frontpage);

	/** The public data is read once, so the page also keeps the saved text itself. */
	async function save(key: 'heading' | 'tagline' | 'statement', text: string) {
		await saveField('here_content', 'meta', `frontpage.${key}`, text);
		publicData.sitemeta = { ...publicData.sitemeta, frontpage: { ...publicData.sitemeta.frontpage, [key]: text } };
	}
</script>

<svelte:head><title>Du er her</title></svelte:head>

<div class="page show" id="page1">
	<div id="frontpage-content">
		{#if publicData.error}
			<p>{publicData.error}</p>
		{:else if front}
			<h1><Editable inline format="plain" value={front.heading ?? ''} onsave={(text) => save('heading', text)} /></h1>
			<p class="tagline"><Editable inline format="plain" value={front.tagline ?? ''} onsave={(text) => save('tagline', text)} /></p>
			<div class="statement">
				<Editable format="plain" value={front.statement ?? ''} class="statement-text" onsave={(text) => save('statement', text)} />
			</div>
		{/if}
	</div>
	<FrontParticles />
</div>
