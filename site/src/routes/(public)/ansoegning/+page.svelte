<script lang="ts">
	import { Editable } from '@simmoe/svelte-cms';
	import { publicData, type Application } from '$lib/public.svelte';
	import { saveField } from '$lib/edit';

	let selected = $state('');

	const app = $derived(publicData.applications.find((item) => item.id === selected) || publicData.applications[0]);

	$effect(() => {
		if (!selected && publicData.applications[0]) selected = publicData.applications[0].id;
	});

	/** The letter is edited as plain text; a blank line separates paragraphs. */
	function letterText(item: Application) {
		return (item.content || []).filter((line) => line !== '---').join('\n\n');
	}

	/** Saves one field of the application and keeps it on the page (the public data is read once). */
	async function save(item: Application, field: string, value: unknown) {
		await saveField('here_applications', item.id, field, value);
		const [head, tail] = field.split('.');
		publicData.applications = publicData.applications.map((entry) => {
			if (entry.id !== item.id) return entry;
			if (!tail) return { ...entry, [head]: value };
			return { ...entry, [head]: { ...((entry as Record<string, any>)[head] ?? {}), [tail]: value } };
		});
	}

	const saveLetter = (item: Application, text: string) =>
		save(
			item,
			'content',
			text.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean)
		);
</script>

<svelte:head><title>Ansøgning</title></svelte:head>

<div class="page show" id="page-application">
	<div id="application-container">
		<div class="application-controls no-print">
			<select class="app-selector" bind:value={selected}>
				{#each publicData.applications as item}
					<option value={item.id}>{item.title}</option>
				{/each}
			</select>
			<div class="print-buttons">
				<a href="/print?id={app?.id}&type=full" target="_blank">Alt</a>
				<a href="/print?id={app?.id}&type=letter" target="_blank">Ansøgning</a>
				<a href="/print?id={app?.id}&type=cv" target="_blank">CV</a>
				<a href="/print?id={app?.id}&type=recommendations" target="_blank">Anbefalinger</a>
			</div>
		</div>
		{#if app}
			<article class="application-document">
				<header class="doc-header">
					<div class="sender-info">
						<h3 class="sender-name">{publicData.contact.name}</h3>
						<p class="sender-phone">{publicData.contact.phone}</p>
					</div>
					<div class="recipient-info">
						<p class="recipient-company"><Editable inline format="plain" value={app.recipient?.company ?? ''} onsave={(text) => save(app, 'recipient.company', text)} /></p>
						<p class="recipient-attn"><Editable inline format="plain" value={app.recipient?.attn ?? ''} onsave={(text) => save(app, 'recipient.attn', text)} /></p>
						<p class="recipient-address"><Editable inline format="plain" value={app.recipient?.address ?? ''} onsave={(text) => save(app, 'recipient.address', text)} /></p>
						<p class="recipient-zip"><Editable inline format="plain" value={app.recipient?.zip ?? ''} onsave={(text) => save(app, 'recipient.zip', text)} /></p>
					</div>
				</header>
				<main class="letter-content">
					<p class="letter-meta date"><Editable inline format="plain" value={app.date ?? ''} onsave={(text) => save(app, 'date', text)} /></p>
					<h1 class="letter-title"><Editable inline format="plain" value={app.title ?? ''} onsave={(text) => save(app, 'title', text)} /></h1>
					<div class="letter-body">
						<Editable format="plain" value={letterText(app)} class="editable-content letter-text" onsave={(text) => saveLetter(app, text)} />
						{#if app.useSignature && publicData.contact.signature}
							<img class="signature-img" src={publicData.contact.signature} alt="" />
						{/if}
					</div>
				</main>
			</article>
		{/if}
	</div>
</div>
