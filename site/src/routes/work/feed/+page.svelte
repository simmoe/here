<script lang="ts">
	import { authState } from '$lib/auth.svelte';
	import { feed, type FeedItem } from '$lib/feed.svelte';
	import PageHeader from '$lib/work/PageHeader.svelte';
	import Empty from '$lib/work/Empty.svelte';

	// Wait for the owner's login before reading: an early read is denied and not retried.
	$effect(() => {
		if (authState.isOwner) feed.listen();
	});

	const dayFmt = new Intl.DateTimeFormat('da-DK', { weekday: 'long', day: 'numeric', month: 'long' });
	const timeFmt = new Intl.DateTimeFormat('da-DK', { hour: '2-digit', minute: '2-digit' });

	const days = $derived.by(() => {
		const out: { label: string; items: FeedItem[] }[] = [];
		for (const item of feed.list) {
			const label = dayFmt.format(new Date((item.tid?.seconds ?? 0) * 1000));
			const last = out.at(-1);
			if (last?.label === label) last.items.push(item);
			else out.push({ label, items: [item] });
		}
		return out;
	});

	const time = (item: FeedItem) => timeFmt.format(new Date((item.tid?.seconds ?? 0) * 1000));
	const source = (item: FeedItem) => (item.kilde && item.kilde !== 'simon' ? `fra ${item.kilde}` : '');
</script>

<div class="w-page">
	<PageHeader eyebrow="Værktøjer" title="Feed" lede="Alt, du beder Claude om, i alle tråde på begge Mac'er. Det nyeste øverst." />

	{#if feed.error}
		<p class="w-note">{feed.error}</p>
	{:else if !feed.ready}
		<p class="w-note">Henter …</p>
	{:else if !feed.list.length}
		<Empty text="Intet i feedet endnu." />
	{:else}
		{#each days as day (day.label)}
			<section class="feed-day">
				<h2 class="feed-dayname">{day.label}</h2>
				<ol class="feed-list">
					{#each day.items as item (item.id)}
						<li class="feed-item">
							<time class="feed-time">{time(item)}</time>
							<div>
								<p class="feed-head">{item.overskrift}</p>
								<p class="feed-meta">
									{[item.emne, item.repo, item.maskine, source(item)].filter(Boolean).join(' · ')}
								</p>
							</div>
						</li>
					{/each}
				</ol>
			</section>
		{/each}
	{/if}
</div>

<style>
	.feed-day {
		margin-top: 2rem;
	}
	.feed-dayname {
		font-size: var(--label-size);
		font-weight: 500;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--ink-faint);
		border-bottom: 1px solid var(--rule);
		padding-bottom: 0.5rem;
		margin: 0;
	}
	.feed-list {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.feed-item {
		display: grid;
		grid-template-columns: 3.5rem 1fr;
		gap: 1rem;
		padding: 0.85rem 0;
		border-bottom: 1px solid var(--rule);
	}
	.feed-time {
		font-size: var(--ui-size);
		color: var(--accent);
		font-variant-numeric: tabular-nums;
		padding-top: 0.1rem;
	}
	.feed-head {
		margin: 0;
		font-size: var(--body-size);
		font-weight: 500;
		color: var(--ink);
	}
	.feed-meta {
		margin: 0.2rem 0 0;
		font-size: var(--meta-size);
		color: var(--ink-soft);
	}
</style>
