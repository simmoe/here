<script lang="ts">
	let { value }: { value?: string } = $props();
</script>

{#if value}<span class="w-status" data-status={value}>{value}</span>{/if}
