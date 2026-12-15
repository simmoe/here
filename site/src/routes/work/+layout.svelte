<script lang="ts">
	import { onMount } from 'svelte';
	import { slide } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { page } from '$app/state';
	import { authState } from '$lib/auth.svelte';
	import { workData } from '$lib/work.svelte';
	import { vidensbank } from '$lib/vidensbank.svelte';
	import { systemPages } from '$lib/system.svelte';
	import './work.css';

	let { children } = $props();

	const path = $derived(page.url.pathname);
	const slideOpts = { duration: 280, easing: cubicOut };

	let menuOpen = $state(false);

	const tools = [
		{ href: '/work/vidensbank', label: 'Vidensbank' },
		{ href: '/work/feed', label: 'Feed' },
		{ href: '/work/sundhed', label: 'Sundhed' },
		{ href: '/work/projekter', label: 'Projekter' },
		{ href: '/work/ideer', label: 'Idéer' },
		{ href: '/work/linkedin', label: 'LinkedIn' },
		{ href: '/work/skills', label: 'Skills' },
		{ href: '/work/system', label: 'System' }
	];

	// The private area does not need the front page's delayed boot: log in straight away.
	onMount(() => authState.init());

	$effect(() => {
		if (authState.isOwner) workData.listen();
	});

	// The banks are listed under Vidensbank while one of its pages is open.
	$effect(() => {
		if (authState.isOwner && path.startsWith('/work/vidensbank')) vidensbank.listen();
	});

	$effect(() => {
		if (authState.isOwner && path.startsWith('/work/system')) systemPages.listen();
	});

	$effect(() => {
		void path;
		menuOpen = false;
	});

	function within(href: string) {
		return path === href || path.startsWith(href + '/');
	}
</script>

<svelte:head>
	<title>Arbejde</title>
	<meta name="robots" content="noindex, nofollow" />
	<link rel="preconnect" href="https://fonts.googleapis.com" />
	<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
	<link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500&display=swap" rel="stylesheet" />
</svelte:head>

{#snippet navBody()}
	<p class="w-eyebrow rail-label">Dagen</p>
	<ul class="rail-list">
		<li><a href="/work/dag" class:active={path === '/work/dag'} aria-current={path === '/work/dag' ? 'page' : undefined}>I dag</a></li>
		<li><a href="/work" class:active={path === '/work'} aria-current={path === '/work' ? 'page' : undefined}>Oversigt</a></li>
	</ul>

	<div class="rail-group">
		<p class="w-eyebrow rail-label">Samlinger</p>
		<ul class="rail-list">
			{#each tools as item}
				<li>
					<a href={item.href} class:active={within(item.href)} aria-current={path === item.href ? 'page' : undefined}>{item.label}</a>
					{#if item.href === '/work/vidensbank' && within(item.href) && vidensbank.banks.length}
						<ul class="rail-sub" transition:slide={slideOpts}>
							{#each vidensbank.banks as bank}
								{@const href = '/work/vidensbank/' + bank.id}
								<li><a {href} class:active={path === href} aria-current={path === href ? 'page' : undefined}>{bank.title || bank.id}</a></li>
							{/each}
						</ul>
					{/if}
					{#if item.href === '/work/system' && within(item.href) && systemPages.pages.length}
						<ul class="rail-sub" transition:slide={slideOpts}>
							{#each systemPages.pages as sp}
								{@const href = '/work/system/' + sp.id}
								<li><a {href} class:active={path === href} aria-current={path === href ? 'page' : undefined}>{sp.title || sp.id}</a></li>
							{/each}
						</ul>
					{/if}
				</li>
			{/each}
		</ul>
	</div>

	{#each workData.classesByYear() as year}
		<div class="rail-group">
			<p class="w-eyebrow rail-label">Hold {year.label}</p>
			<ul class="rail-list">
				{#each year.items as item}
					{@const href = '/work/hold/' + item.id}
					<li><a {href} class:active={within(href)} aria-current={path === href ? 'page' : undefined}>{item.title}</a></li>
				{/each}
			</ul>
		</div>
	{/each}
{/snippet}

{#if !authState.ready}
	<div class="work-gate">
		<img src="/assets/moelogo-288.png" alt="" width="72" height="72" />
	</div>
{:else if !authState.isOwner}
	<div class="work-gate">
		<button type="button" class="work-gate-logo" onclick={() => authState.login()} aria-label="Log ind" disabled={authState.busy}>
			<img src="/assets/moelogo-288.png" alt="" width="72" height="72" />
		</button>
		{#if authState.error}
			<p class="status">{authState.error}</p>
		{/if}
	</div>
{:else}
	<div class="work-shell">
		<aside class="rail">
			<div class="rail-brand">
				<a href="/work">
					<span class="w-eyebrow">Simon Moe</span>
					<span class="rail-name">Arbejde</span>
				</a>
				<button
					type="button"
					class="rail-toggle"
					aria-expanded={menuOpen}
					aria-controls="work-nav-mobile"
					onclick={() => (menuOpen = !menuOpen)}>{menuOpen ? 'Luk' : 'Menu'}</button
				>
			</div>
			<nav class="rail-nav" aria-label="Arbejde">
				{@render navBody()}
			</nav>
			{#if menuOpen}
				<nav id="work-nav-mobile" class="rail-nav-mobile" aria-label="Arbejde" transition:slide={slideOpts}>
					{@render navBody()}
					<div class="rail-foot">
						<a href="/" data-sveltekit-reload>Forsiden</a>
						<button type="button" onclick={() => authState.logout()}>Log ud</button>
					</div>
				</nav>
			{/if}
			<div class="rail-foot rail-foot-desk">
				<a href="/" data-sveltekit-reload>Forsiden</a>
				<button type="button" onclick={() => authState.logout()}>Log ud</button>
			</div>
		</aside>
		<main class="work-main">
			{@render children()}
		</main>
	</div>
{/if}
