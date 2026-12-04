<script lang="ts">
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';

	onMount(() => {
		void goto('/work/vidensbank', { replaceState: true });
	});
</script>
