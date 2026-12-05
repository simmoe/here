<script lang="ts">
	import { imageUrl } from './ideer.svelte';

	let { path, alt = '', class: className = '' }: { path: string; alt?: string; class?: string } = $props();

	let src = $state('');
	let failed = $state(false);

	$effect(() => {
		const current = path;
		src = '';
		failed = false;
		imageUrl(current).then(
			(url) => {
				if (current === path) src = url;
			},
			(error) => {
				console.error(error);
				if (current === path) failed = true;
			}
		);
	});
</script>

{#if src}
	<img {src} {alt} class={className} loading="lazy" />
{:else}
	<span class="idea-img-wait {className}">{failed ? 'Billedet kunne ikke hentes' : ''}</span>
{/if}
