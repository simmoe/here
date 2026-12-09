<script lang="ts">
	import { workData } from '$lib/work.svelte';
	import PageHeader from '$lib/work/PageHeader.svelte';

	const shortcuts = [
		{ href: '/work/dag', label: 'I dag', meta: 'Kalender, noter og opgaver' },
		{ href: '/work/vidensbank', label: 'Vidensbank', meta: 'Samlet viden og positioner' },
		{ href: '/work/projekter', label: 'Projekter', meta: 'Projekter, før de får eget repo' },
		{ href: '/work/ideer', label: 'Idéer', meta: 'Kort til forløb og stationer' },
		{ href: '/work/linkedin', label: 'LinkedIn', meta: 'Idéer, kladder og opslag med stats' },
		{ href: '/work/skills', label: 'Skills', meta: 'Hvad assistenten kan' }
	];
</script>

<svelte:head><title>Arbejde</title></svelte:head>

<div class="w-page">
	<PageHeader eyebrow="Simon Moe" title="Arbejde" />

	<section class="w-section">
		<p class="w-eyebrow">Genveje</p>
		<ul class="w-rows">
			{#each shortcuts as item, index}
				<li>
					<a href={item.href}>
						<span class="w-num">{index + 1}</span>
						<span class="w-row-title">{item.label}</span>
						<span class="w-meta">{item.meta}</span>
					</a>
				</li>
			{/each}
		</ul>
	</section>

	{#each workData.classesByYear() as year}
		<section class="w-section">
			<p class="w-eyebrow">Hold {year.label}</p>
			<ul class="w-rows">
				{#each year.items as item, index}
					<li>
						<a href="/work/hold/{item.id}">
							<span class="w-num">{index + 1}</span>
							<span class="w-row-title">{item.title}</span>
							<span class="w-meta">{workData.enrollmentsFor(item.id).length} elever</span>
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/each}
</div>
