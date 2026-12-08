<script lang="ts">
	import { page } from '$app/state';
	import { renderMarkdown } from '@simmoe/svelte-cms';
	import { authState } from '$lib/auth.svelte';
	import { systemPages } from '$lib/system.svelte';
	import PageHeader from '$lib/work/PageHeader.svelte';

	const id = $derived(page.params.id ?? '');
	const doc = $derived(systemPages.page(id));
	const sections = $derived(doc?.sections ?? []);

	$effect(() => {
		if (authState.isOwner) systemPages.listen();
	});
</script>

<svelte:head><title>{doc?.title || 'System'}</title></svelte:head>

<div class="w-page w-page-wide">
	{#if systemPages.error}
		<p class="w-note">{systemPages.error}</p>
	{:else if !systemPages.ready}
		<p class="w-note">Henter …</p>
	{:else if !doc}
		<PageHeader eyebrow="System" eyebrowHref="/work/system" title="Siden findes ikke" />
	{:else}
		<div class="w-doc" class:has-toc={sections.length > 1}>
			<article class="w-doc-main">
				<PageHeader eyebrow={doc.group ?? 'System'} eyebrowHref="/work/system" title={doc.title ?? id} />
				{#if doc.intro}<div class="w-prose w-intro">{@html renderMarkdown(doc.intro)}</div>{/if}
				{#each sections as section (section.id)}
					<section class="w-doc-section" id="s-{section.id}">
						<header class="w-doc-section-head"><h2>{section.title}</h2></header>
						<div class="w-prose">{@html renderMarkdown(section.body)}</div>
					</section>
				{/each}
				{#if doc.source}<p class="w-note">Kilde: {doc.source}. Rettes dér, ikke her.</p>{/if}
			</article>

			{#if sections.length > 1}
				<nav class="w-toc" aria-label="Sektioner">
					<p class="w-eyebrow">Indhold</p>
					<ol>
						{#each sections as section, index}
							<li><a href="#s-{section.id}"><span class="w-num">{index + 1}</span>{section.title}</a></li>
						{/each}
					</ol>
				</nav>
			{/if}
		</div>
	{/if}
</div>
