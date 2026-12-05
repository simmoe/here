<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		eyebrow = '',
		eyebrowHref = '',
		title,
		lede = '',
		actions
	}: {
		eyebrow?: string;
		eyebrowHref?: string;
		title: string;
		lede?: string;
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
		<h1 class="w-title">{title}</h1>
		{#if lede}<p class="w-lede">{lede}</p>{/if}
	</div>
	{#if actions}<div class="w-head-actions">{@render actions()}</div>{/if}
</header>
