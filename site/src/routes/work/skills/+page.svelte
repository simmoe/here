<script lang="ts">
	import { skills } from '$lib/skills';
	import PageHeader from '$lib/work/PageHeader.svelte';
</script>

<svelte:head><title>Skills</title></svelte:head>

<div class="w-page">
	<PageHeader eyebrow="Samlinger" title="Skills" lede="Det, assistenten kan gøre for dig." />

	<ul class="w-rows w-rows-text w-section">
		{#each skills as skill, index (skill.id)}
			<li>
				<div class="w-row-static">
					<span class="w-num">{index + 1}</span>
					<span class="w-row-body">
						<span class="w-row-title">{skill.title}</span>
						<span class="w-row-desc">{skill.description}</span>
					</span>
				</div>
			</li>
		{/each}
	</ul>
</div>
