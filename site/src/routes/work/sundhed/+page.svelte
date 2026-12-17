<script lang="ts">
	import { authState } from '$lib/auth.svelte';
	import { sundhed, type Prove, type ProgramPunkt } from '$lib/sundhed.svelte';
	import PageHeader from '$lib/work/PageHeader.svelte';
	import Empty from '$lib/work/Empty.svelte';

	// Wait for the owner's login before reading: an early read is denied and not retried.
	$effect(() => {
		if (authState.isOwner) sundhed.listen();
	});

	const DAY = 864e5;
	const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
	const noon = (s: string) => Date.parse(`${s}T12:00:00Z`);
	const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Copenhagen' });
	const dayFmt = new Intl.DateTimeFormat('da-DK', { weekday: 'short', day: 'numeric', month: 'numeric', timeZone: 'UTC' });
	const dateFmt = new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

	// The last 14 days, oldest first.
	const days = Array.from({ length: 14 }, (_, k) => iso(noon(today) - (13 - k) * DAY));

	const due = (p: ProgramPunkt, d: string) =>
		p.hyppighed === 'dagligt' || (p.hyppighed === 'hver2' && !!p.start && d >= p.start && Math.round((noon(d) - noon(p.start)) / DAY) % 2 === 0);
	// Same rule as dayStatus in personal-assistant/scripts/sundhed-core.mjs.
	function status(p: ProgramPunkt, d: string): { gjort: boolean; variant?: string; sprunget?: boolean } {
		const es = sundhed.log.filter((e) => e.aktivitet === p.id && e.dato === d);
		if (es.some((e) => e.sprunget)) return { gjort: false, sprunget: true };
		const v = es.find((e) => e.variant);
		if (v) return { gjort: true, variant: v.variant };
		if (es.length) return { gjort: true };
		return { gjort: !!p.auto && d >= (p.start ?? '0000') && d <= today };
	}
	const rule = (p: ProgramPunkt) =>
		p.hyppighed === 'dagligt'
			? `Hver dag${p.minutter ? `, ca. ${p.minutter} min` : ''}`
			: p.hyppighed === 'ugentlig'
				? `Mindst ${p.gange ?? 1} gang om ugen`
				: `Hver anden dag${p.saet ? `, ${p.saet} × ${p.gentagelser}` : ''}`;
	const ruleFull = (p: ProgramPunkt) => rule(p) + (p.standard ? `, ${p.standard}` : '');

	const kost = $derived(sundhed.log.filter((e) => e.art === 'kost').sort((a, b) => b.dato.localeCompare(a.dato)).slice(0, 10));
	const andet = $derived(
		sundhed.log.filter((e) => e.art === 'traening' && !sundhed.program.some((p) => p.id === e.aktivitet)).sort((a, b) => b.dato.localeCompare(a.dato)).slice(0, 10)
	);

	// Lab results grouped per analysis, each as a small series over time with its reference range.
	const analyser = $derived.by(() => {
		const by = new Map<string, Prove[]>();
		for (const p of sundhed.prover) {
			if (typeof p.vaerdi !== 'number') continue;
			by.set(p.analyse, [...(by.get(p.analyse) ?? []), p]);
		}
		return [...by.entries()]
			.map(([navn, rows]) => ({ navn, rows: rows.sort((a, b) => a.dato.localeCompare(b.dato)) }))
			.sort((a, b) => a.navn.localeCompare(b.navn, 'da'));
	});
	// The lab's own flag wins; else compare with the range.
	const outside = (p: Prove) =>
		p.markering ? p.markering !== 'Normal' : typeof p.vaerdi === 'number' && ((p.lav != null && p.vaerdi < p.lav) || (p.hoj != null && p.vaerdi > p.hoj));

	const W = 240, H = 56, PAD = 6;
	function spark(rows: Prove[]) {
		const vals = rows.map((r) => r.vaerdi as number);
		const last = rows.at(-1)!;
		const lo = Math.min(...vals, last.lav ?? Infinity), hi = Math.max(...vals, last.hoj ?? -Infinity);
		const span = hi - lo || 1;
		const t0 = noon(rows[0].dato), t1 = noon(last.dato), tspan = t1 - t0 || 1;
		const x = (d: string) => (rows.length === 1 ? W / 2 : PAD + ((noon(d) - t0) / tspan) * (W - 2 * PAD));
		const y = (v: number) => H - PAD - ((v - lo) / span) * (H - 2 * PAD);
		const band = last.lav != null || last.hoj != null ? { y1: y(last.hoj ?? hi), y2: y(last.lav ?? lo) } : null;
		const pts = rows.map((r) => ({ x: x(r.dato), y: y(r.vaerdi as number), ud: outside(r) }));
		return { band, pts, path: pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('') };
	}
</script>

<div class="w-page w-page-wide">
	<PageHeader eyebrow="Værktøjer" title="Sundhed" lede="Dit træningsprogram, det du har noteret, og dine blodprøver. Kun du kan se siden." />

	{#if sundhed.error}
		<p class="w-note">{sundhed.error}</p>
	{:else if !sundhed.ready}
		<p class="w-note">Henter …</p>
	{:else}
		<section class="sh-sec">
			<h2 class="sh-h">Træningsprogram</h2>
			{#if !sundhed.program.length}
				<Empty text="Intet program endnu." />
			{:else}
				<div class="sh-rul">
					<table class="sh-grid">
						<thead>
							<tr>
								<th scope="col">Øvelse</th>
								{#each days as d (d)}<th scope="col" class="sh-day" class:sh-today={d === today}>{dayFmt.format(new Date(noon(d)))}</th>{/each}
							</tr>
						</thead>
						<tbody>
							{#each sundhed.program as p (p.id)}
								<tr>
									<th scope="row"><b>{p.navn}</b><br /><span class="w-meta">{ruleFull(p)}</span></th>
									{#each days as d (d)}
										{@const st = status(p, d)}
										<td class="sh-cell">
											{#if st.variant}<span class="sh-dot sh-variant" title="{st.variant[0].toUpperCase() + st.variant.slice(1)}{p.standard ? ` i stedet for ${p.standard}` : ''}"></span>
											{:else if st.sprunget}<span class="sh-dot sh-miss" title="Sprunget over"></span>
											{:else if st.gjort}<span class="sh-dot sh-done" title="Gjort{p.standard ? `: ${p.standard}` : ''}"></span>
											{:else if p.hyppighed === 'hver2' && due(p, d) && d <= today}<span class="sh-dot sh-miss" title="Ikke noteret"></span>
											{:else if due(p, d) && p.hyppighed === 'hver2'}<span class="sh-dot sh-plan" title="Planlagt"></span>{/if}
										</td>
									{/each}
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
				<p class="w-note">Fyldt prik: gjort. Lys prik: gjort på en anden måde (hold musen over den). Hul prik: planlagt eller ikke gjort. Qigong regnes som gjort hver dag, medmindre du siger andet.</p>
			{/if}
		</section>

		<section class="sh-sec">
			<h2 class="sh-h">Blodprøver</h2>
			{#if !analyser.length}
				<Empty text="Ingen blodprøver hentet endnu. De hentes fra sundhed.dk, når du har logget ind med MitID." />
			{:else}
				<div class="sh-labs">
					{#each analyser as a (a.navn)}
						{@const s = spark(a.rows)}
						{@const last = a.rows.at(-1)!}
						<figure class="sh-lab">
							<figcaption>
								<b>{a.navn}</b>
								<span class="sh-val" class:sh-out={outside(last)}>{last.vaerdi}{last.enhed ? ` ${last.enhed}` : ''}</span>
								<span class="w-meta">{dateFmt.format(new Date(noon(last.dato)))}{last.lav != null || last.hoj != null ? ` · normal ${last.lav ?? ''}–${last.hoj ?? ''}` : ''}</span>
							</figcaption>
							<svg viewBox="0 0 {W} {H}" role="img" aria-label="{a.navn} over tid, {a.rows.length} målinger">
								{#if s.band}<rect x="0" y={s.band.y1} width={W} height={Math.max(1, s.band.y2 - s.band.y1)} class="sh-band" />{/if}
								<path d={s.path} class="sh-line" />
								{#each s.pts as p, i (i)}<circle cx={p.x} cy={p.y} r="3" class:sh-pout={p.ud} class="sh-pt" />{/each}
							</svg>
						</figure>
					{/each}
				</div>
				<p class="w-note">Det lyse bånd er normalområdet fra seneste svar. Røde punkter ligger uden for.</p>
			{/if}
		</section>

		<section class="sh-sec sh-two">
			<div>
				<h2 class="sh-h">Kost</h2>
				{#if !kost.length}<Empty text="Intet noteret endnu." />{:else}
					<ul class="sh-list">{#each kost as k (k.id)}<li><span class="w-meta">{dayFmt.format(new Date(noon(k.dato)))}</span> {k.note}</li>{/each}</ul>
				{/if}
			</div>
			<div>
				<h2 class="sh-h">Anden træning</h2>
				{#if !andet.length}<Empty text="Intet noteret endnu." />{:else}
					<ul class="sh-list">{#each andet as k (k.id)}<li><span class="w-meta">{dayFmt.format(new Date(noon(k.dato)))}</span> {k.aktivitet}{k.note ? `: ${k.note}` : ''}</li>{/each}</ul>
				{/if}
			</div>
		</section>
	{/if}
</div>

<style>
	.sh-sec { margin-top: 2.5rem; }
	.sh-h { font-size: var(--heading-size); font-weight: 600; margin: 0 0 0.75rem; }
	.sh-rul { overflow-x: auto; }
	.sh-grid { border-collapse: collapse; font-size: var(--ui-size); }
	.sh-grid th, .sh-grid td { border-bottom: 1px solid var(--rule); padding: 0.5rem 0.4rem; text-align: left; vertical-align: middle; }
	.sh-grid th[scope='row'] { min-width: 11rem; font-weight: 400; }
	.sh-day { font-weight: 400; color: var(--ink-faint); font-size: var(--meta-size); white-space: nowrap; text-align: center !important; }
	.sh-today { color: var(--ink); font-weight: 600; }
	.sh-cell { text-align: center !important; min-width: 2.6rem; }
	.sh-dot { display: inline-block; width: 0.7rem; height: 0.7rem; border-radius: 50%; }
	.sh-done { background: var(--accent); }
	.sh-variant { background: var(--accent); opacity: 0.45; }
	.sh-plan { border: 1.5px solid var(--ink-faint); }
	.sh-miss { border: 1.5px solid #c0392b; }
	.sh-labs { display: grid; grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr)); gap: 1rem 1.5rem; }
	.sh-lab { margin: 0; padding: 0.75rem 0; border-top: 1px solid var(--rule); }
	.sh-lab figcaption { display: grid; gap: 0.1rem; font-size: var(--ui-size); margin-bottom: 0.4rem; }
	.sh-val { font-size: var(--title-size); font-variant-numeric: tabular-nums; }
	.sh-out { color: #c0392b; }
	.sh-lab svg { width: 100%; height: auto; display: block; }
	.sh-band { fill: var(--tint); }
	.sh-line { fill: none; stroke: var(--ink-soft); stroke-width: 1.5; }
	.sh-pt { fill: var(--ink); }
	.sh-pout { fill: #c0392b; }
	.sh-two { display: grid; grid-template-columns: 1fr 1fr; gap: 2rem; }
	.sh-list { list-style: none; padding: 0; margin: 0; font-size: var(--ui-size); }
	.sh-list li { padding: 0.35rem 0; border-bottom: 1px solid var(--rule); }
	@media (max-width: 760px) { .sh-two { grid-template-columns: 1fr; } }
</style>
