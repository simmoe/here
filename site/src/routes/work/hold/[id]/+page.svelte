<script lang="ts">
	import { page } from '$app/state';
	import { slide } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
	import { getDb } from '$lib/firebase/client';
	import ScoreMarks from '$lib/ScoreMarks.svelte';
	import PageHeader from '$lib/work/PageHeader.svelte';
	import { formatDate, yearLabel, workData } from '$lib/work.svelte';

	const classId = $derived(page.params.id ?? '');
	const current = $derived(workData.classes.find((item) => item.id === classId));
	const rows = $derived(workData.enrollmentsFor(classId));

	let status = $state('');
	let openId = $state<string | null>(null);
	let drafts = $state<Record<string, string>>({});
	let seenHash = '';

	const timers = new Map<string, ReturnType<typeof setTimeout>>();
	const slideOpts = { duration: 280, easing: cubicOut };

	$effect(() => {
		const hash = page.url.hash;
		const key = classId + hash;
		if (key === seenHash) return;
		seenHash = key;
		openId = hash.replace(/^#/, '') || null;
	});

	function toggleStudent(id: string) {
		openId = openId === id ? null : id;
	}

	function shown(enrollmentId: string, key: string, stored?: string) {
		const id = `${enrollmentId}:${key}`;
		return drafts[id] ?? stored ?? '';
	}

	function saveEnrollment(enrollmentId: string, key: string, value: string) {
		const id = `${enrollmentId}:${key}`;
		drafts[id] = value;
		clearTimeout(timers.get(id));
		status = 'Gemmer…';
		timers.set(id, setTimeout(async () => {
			try {
				await updateDoc(doc(getDb(), 'here_private_enrollments', enrollmentId), {
					[`values.${key}`]: value,
					updatedAt: serverTimestamp()
				});
				status = 'Gemt';
			} catch (error) {
				console.error(error);
				status = 'Kunne ikke gemme.';
			}
		}, 400));
	}

</script>

<svelte:head><title>{current?.title || 'Hold'}</title></svelte:head>

<div class="w-page">
{#if current}
	<PageHeader
		eyebrow={'Hold ' + yearLabel(current.year)}
		title={current.title}
		lede={[current.subject, current.level, rows.length + ' elever'].filter(Boolean).join(' · ')}
	/>
	<p class="w-note">{status}</p>
	<ul class="pupils">
		{#each rows as row}
			{@const open = openId === row.enrollment.studentId}
			<li class:open>
				<button
					type="button"
					class="pupil"
					aria-expanded={open}
					onclick={() => toggleStudent(row.enrollment.studentId)}
				>
					<span class="chevron" aria-hidden="true"></span>
					<span class="name">{row.student?.name || 'Ukendt elev'}</span>
					{#if row.student?.birthDate || row.enrollment.studyLine}
						<span class="pupil-meta">
							{#if row.student?.birthDate}<span class="birth">{formatDate(row.student.birthDate)}</span>{/if}
							{#if row.student?.birthDate && row.enrollment.studyLine}<br />{/if}
							{#if row.enrollment.studyLine}<span class="line">{row.enrollment.studyLine}</span>{/if}
						</span>
					{/if}
				</button>
				{#if open}
					<div class="pupil-body" transition:slide={slideOpts}>
						{#each current.fields || [] as field}
							{#if field.kind === 'score'}
								<div class="setting">
									<span>{field.label}</span>
									<ScoreMarks
										value={shown(row.enrollment.id, field.key, row.enrollment.values?.[field.key])}
										onpick={(value) => saveEnrollment(row.enrollment.id, field.key, value)}
									/>
								</div>
							{:else}
								<label>
									<span>{field.label}</span>
									{#if field.kind === 'line'}
										<input
											value={shown(row.enrollment.id, field.key, row.enrollment.values?.[field.key])}
											oninput={(event) => saveEnrollment(row.enrollment.id, field.key, event.currentTarget.value)}
										/>
									{:else}
										<textarea
											rows="4"
											value={shown(row.enrollment.id, field.key, row.enrollment.values?.[field.key])}
											oninput={(event) => saveEnrollment(row.enrollment.id, field.key, event.currentTarget.value)}
										></textarea>
									{/if}
								</label>
							{/if}
						{/each}
					</div>
				{/if}
			</li>
		{/each}
	</ul>
{:else}
	<PageHeader eyebrow="Hold" title="Holdet findes ikke" />
{/if}
</div>
