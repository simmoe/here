<script lang="ts">
	/** The system at a glance, in the house diagram style (skill `diagrammer`). Static: names only, no data. */
	type Card = { x: number; y: number; w: number; h: number; title: string; body: string; fill: string; href?: string };

	const cards: Card[] = [
		{ x: 24, y: 24, w: 300, h: 84, title: 'Regler og arbejdsgange', body: 'CLAUDE.md, skills, Firebase-regler', fill: '#e8f0f9', href: '/work/system/arbejdsgange' },
		{ x: 356, y: 24, w: 300, h: 84, title: 'Pædagogik', body: 'guides/paedagogik: tekst, tabeller, figurer', fill: '#fdf6dc', href: '/work/system/paedagogik' },
		{ x: 190, y: 150, w: 300, h: 84, title: 'svelte-cms', body: 'redigerbar tekst, egen version pr. site', fill: '#e6f4ea', href: '/work/system/sites' },
		{ x: 24, y: 276, w: 146, h: 84, title: 'Informatik C', body: 'informatik-c-2026', fill: '#fbe9ec', href: '/work/system/sites' },
		{ x: 182, y: 276, w: 146, h: 84, title: 'Teknikfag DDU', body: 'teknikfag-ddu', fill: '#fbe9ec', href: '/work/system/sites' },
		{ x: 340, y: 276, w: 146, h: 84, title: 'here', body: '/work, denne side', fill: '#fbe9ec', href: '/work/system/sites' },
		{ x: 498, y: 276, w: 146, h: 84, title: 'Øvrige sites', body: 'fx Fællesbandet', fill: '#fbe9ec', href: '/work/system/sites' },
		{ x: 24, y: 394, w: 620, h: 64, title: 'Firebase p5-firebase-eebc1', body: 'hosting og data for alle sites; reglerne ligger i personal-assistant/infra', fill: '#f3f5f7', href: '/work/system/database' }
	];

	const lines = [
		'M60 108 L60 274',
		'M620 108 L620 274',
		'M340 234 L340 255 L105 255 Q97 255 97 263 L97 274',
		'M340 255 L247 255 Q255 255 255 263 L255 274',
		'M340 255 L405 255 Q413 255 413 263 L413 274',
		'M97 360 L97 392',
		'M255 360 L255 392',
		'M413 360 L413 392',
		'M571 360 L571 392'
	];
	const ends = [
		[60, 108], [60, 274], [620, 108], [620, 274], [340, 234], [97, 274], [255, 274], [413, 274],
		[97, 360], [97, 392], [255, 360], [255, 392], [413, 360], [413, 392], [571, 360], [571, 392]
	];
</script>

<figure class="kort">
	<div class="lærred">
		<svg viewBox="0 0 680 478" role="img" aria-labelledby="kort-titel">
			<title id="kort-titel">Regler og pædagogik styrer sitene, svelte-cms er fælles kode, og alt kører på Firebase.</title>
			<defs>
				<filter id="skygge" x="-5%" y="-5%" width="110%" height="120%"><feDropShadow dx="0" dy="1" stdDeviation="1.2" flood-opacity="0.14" /></filter>
			</defs>
			{#each lines as d}<path {d} fill="none" stroke="#6a7d8c" stroke-width="1.4" stroke-dasharray="5 4" />{/each}
			{#each ends as [cx, cy]}<circle {cx} {cy} r="2.6" fill="#6a7d8c" />{/each}
			<text x="68" y="194" class="note">styrer</text>
			<text x="612" y="194" class="note" text-anchor="end">styrer</text>
			{#each cards as c}
				<a href={c.href}>
					<g filter="url(#skygge)">
						<rect x={c.x} y={c.y} width={c.w} height={c.h} rx="8" fill="#fff" stroke="#c9d3db" />
					</g>
					<path d="M{c.x + 0.5} {c.y + 30} V{c.y + 8} Q{c.x + 0.5} {c.y + 0.5} {c.x + 8} {c.y + 0.5} H{c.x + c.w - 8} Q{c.x + c.w - 0.5} {c.y + 0.5} {c.x + c.w - 0.5} {c.y + 8} V{c.y + 30} Z" fill={c.fill} />
					<line x1={c.x} x2={c.x + c.w} y1={c.y + 30} y2={c.y + 30} stroke="#c9d3db" />
					<text x={c.x + 12} y={c.y + 20} class="titel">{c.title}</text>
					<text x={c.x + 12} y={c.y + 54} class="tekst">{c.body}</text>
				</a>
			{/each}
		</svg>
	</div>
	<figcaption class="w-note">Klik på en kasse for at åbne den side, der beskriver den.</figcaption>
</figure>

<style>
	.kort { margin: 1.5rem 0 2.5rem; }
	.lærred {
		overflow-x: auto;
		border-radius: 14px;
		background-color: #f3f5f7;
		background-image: radial-gradient(#d5dde4 1px, transparent 1px);
		background-size: 18px 18px;
		padding: 0.5rem;
	}
	svg { display: block; width: 100%; min-width: 640px; max-width: 720px; margin-inline: auto; font-family: Inter, system-ui, sans-serif; }
	.titel { font-size: 13px; font-weight: 600; fill: #34414b; }
	.tekst { font-size: 12.5px; fill: #44515c; }
	.note { font-size: 11.5px; fill: #6a7d8c; }
	a:hover rect { stroke: #8fa3b3; }
</style>
