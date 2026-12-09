<script lang="ts">
	import { authState } from '$lib/auth.svelte';
	import { goto } from '$app/navigation';
	import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
	import { getDb } from '$lib/firebase/client';
	import { PROJECTS, QUIET_DAYS, daysQuiet, projekter, quietLabel, type ProjectStatus } from '$lib/projekter.svelte';
	import IdeaImage from '$lib/IdeaImage.svelte';
	import PageHeader from '$lib/work/PageHeader.svelte';
	import Empty from '$lib/work/Empty.svelte';

	const GROUPS: { key: ProjectStatus; label: string }[] = [
		{ key: 'i gang', label: 'I gang' },
		{ key: 'idé', label: 'Idéer' },
		{ key: 'flyttet', label: 'Flyttet' }
	];

	let query = $state('');
	let status = $state('');
	let busy = $state(false);

	// Wait for the owner's login before reading: an early read is denied and not retried.
	$effect(() => {
		if (authState.isOwner) projekter.listen();
	});

	const shown = $derived.by(() => {
		const words = query.toLowerCase().split(/\s+/).filter(Boolean);
		if (!words.length) return projekter.list;
		return projekter.list.filter((project) => {
			const text = [project.title, project.summary, project.links, ...(project.sections ?? []).flatMap((s) => [s.title, s.body])]
				.join(' ')
				.toLowerCase();
			return words.every((word) => text.includes(word));
		});
	});

	const groups = $derived(
		GROUPS.map((group) => ({ ...group, items: shown.filter((project) => (project.status ?? 'idé') === group.key) })).filter(
			(group) => group.items.length
		)
	);

	async function create() {
		busy = true;
		status = '';
		try {
			const id = 'projekt-' + Date.now().toString(36);
			await setDoc(doc(getDb(), PROJECTS, id), {
				title: 'Nyt projekt',
				summary: '',
				status: 'idé',
				home: '',
				links: '',
				sections: [],
				images: [],
				createdAt: serverTimestamp(),
				updatedAt: serverTimestamp()
			});
			await goto(`/work/projekter/${id}?ny=1`);
		} catch (error) {
			console.error(error);
			status = 'Kunne ikke oprette projektet.';
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head><title>Projekter</title></svelte:head>

<div class="w-page w-page-wide">
	<PageHeader eyebrow="Samlinger" title="Projekter" lede="Et sted at bo, før et projekt får sit eget repo eller site.">
		{#snippet actions()}
			<button type="button" class="w-btn primary" onclick={create} disabled={busy || !projekter.ready || !!projekter.error}>Nyt projekt</button>
		{/snippet}
	</PageHeader>
	<p class="w-note">{status}</p>

	{#if projekter.error}
		<p class="w-note">{projekter.error}</p>
	{:else if !projekter.ready}
		<p class="w-note">Henter …</p>
	{:else}
		{#if projekter.list.length > 4}
			<div class="w-filters">
				<input class="w-field w-search" type="search" bind:value={query} placeholder="Søg i projekterne" aria-label="Søg" />
			</div>
		{/if}

		{#each groups as group (group.key)}
			<section class="w-section">
				<p class="w-eyebrow">{group.label} · {group.items.length}</p>
				<ul class="w-cards">
					{#each group.items as project (project.id)}
						{@const days = daysQuiet(project)}
						<li>
							<a class="w-card" href="/work/projekter/{project.id}">
								<span class="w-card-media">
									{#if project.images?.length}
										<IdeaImage path={project.images[0].path} class="w-card-img" />
									{:else}
										<span class="w-card-blank" aria-hidden="true">{(project.title || '·').slice(0, 1)}</span>
									{/if}
								</span>
								<span class="w-card-top">
									<span class="w-meta" class:p-quiet={project.status === 'i gang' && days !== null && days >= QUIET_DAYS}
										>Rørt {quietLabel(days)}</span
									>
								</span>
								<span class="w-card-title">{project.title || 'Uden titel'}</span>
								{#if project.summary}<span class="w-card-excerpt">{project.summary}</span>{/if}
								{#if project.status === 'flyttet' && project.home}<span class="w-card-tags">Bor nu i {project.home.replace(/^https?:\/\//, '')}</span>{/if}
							</a>
						</li>
					{/each}
				</ul>
			</section>
		{:else}
			<Empty text={projekter.list.length ? 'Ingen projekter passer på søgningen.' : 'Ingen projekter endnu.'} />
		{/each}
	{/if}
</div>

<style>
	.p-quiet {
		color: #b4532a;
	}
</style>
