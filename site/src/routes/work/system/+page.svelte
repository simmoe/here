<script lang="ts">
	import { renderMarkdown } from '@simmoe/svelte-cms';
	import { authState } from '$lib/auth.svelte';
	import { systemPages } from '$lib/system.svelte';
	import PageHeader from '$lib/work/PageHeader.svelte';
	import SystemKort from '$lib/work/SystemKort.svelte';

	const oversigt = $derived(systemPages.page('oversigt'));
	const built = $derived(oversigt?.builtAt ? new Date(oversigt.builtAt).toLocaleString('da-DK', { dateStyle: 'long', timeStyle: 'short' }) : '');

	$effect(() => {
		if (authState.isOwner) systemPages.listen();
	});
</script>

<svelte:head><title>System</title></svelte:head>

<div class="w-page w-page-wide">
	<PageHeader eyebrow="Samlinger" title="System" lede="Regler, arbejdsgange, sites, database og planer, samlet ét sted." />

	<SystemKort />

	{#if systemPages.error}
		<p class="w-note">{systemPages.error}</p>
	{:else if !systemPages.ready}
		<p class="w-note">Henter …</p>
	{:else}
		{#if oversigt?.intro}<div class="w-prose w-intro">{@html renderMarkdown(oversigt.intro)}</div>{/if}
		{#each systemPages.grouped() as { group, items }}
			<section class="w-section">
				<p class="w-eyebrow">{group}</p>
				<ul class="w-rows">
					{#each items as item, index}
						<li>
							<a href="/work/system/{item.id}">
								<span class="w-num">{index + 1}</span>
								<span class="w-row-title">{item.title || item.id}</span>
								<span class="w-meta">{item.sections?.length ?? 0} afsnit</span>
							</a>
						</li>
					{/each}
				</ul>
			</section>
		{/each}
		{#if built}<p class="w-note">Bygget {built} på {oversigt?.machine}.</p>{/if}
	{/if}
</div>
