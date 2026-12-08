<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		eyebrow = '',
		eyebrowHref = '',
		title = '',
		heading,
		lede = '',
		ledeContent,
		actions
	}: {
		eyebrow?: string;
		eyebrowHref?: string;
		title?: string;
		/** Replaces `title` as the h1's content (e.g. an editable field). */
		heading?: Snippet;
		lede?: string;
		/** Replaces `lede` (e.g. an editable field). */
		ledeContent?: Snippet;
		actions?: Snippet;
	} = $props();
</script>

<header class="w-head">
	<div class="w-head-text">
		{#if eyebrow}
			{#if eyebrowHref}
				<a class="w-eyebrow w-eyebrow-link" href={eyebrowHref}>{eyebrow}</a>
			{:else}
				<p class="w-eyebrow">{eyebrow}</p>
			{/if}
		{/if}
		<h1 class="w-title">{#if heading}{@render heading()}{:else}{title}{/if}</h1>
		{#if ledeContent}<div class="w-lede">{@render ledeContent()}</div>{:else if lede}<p class="w-lede">{lede}</p>{/if}
	</div>
	{#if actions}<div class="w-head-actions">{@render actions()}</div>{/if}
</header>
