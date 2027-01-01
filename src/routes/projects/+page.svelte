<script lang="ts">
	import { onMount } from 'svelte';
	import { claimStatus } from '#lib/status.svelte.ts';
	import { SITE_NAME } from '#lib/site.ts';
	import { projects } from '#lib/projects.ts';
	import { initSpace } from '#lib/projects/space.ts';
	import Seo from '#lib/components/Seo.svelte';

	// 상태바 주인이 된다. 떠날 때 release() — 그 사이 다른 페이지가 주인이 됐으면 건드리지 않는다
	const { status, release } = claimStatus();
	const setGauge = (seen: number, total: number) => {
		status.gauge = {
			label: 'EXPLORED',
			value: total ? seen / total : 0,
			text: `${seen}/${total}`,
			transition: 'width 0.4s steps(8)'
		};
	};
	// 프리렌더(SSR)에도 나오도록 처음 값은 바로 넣는다
	setGauge(0, projects.length);

	let root: HTMLDivElement;

	onMount(() => {
		// 캔버스 이름표가 VT323을 쓴다. 대체 글꼴로 먼저 그려지지 않게 폰트를 받은 뒤 시작한다.
		// 폰트가 늦거나 실패해도 1.5초 뒤에는 시작한다 (매 프레임 다시 그리므로 늦게 와도 바로 반영된다).
		let alive = true;
		let cleanup: (() => void) | undefined;
		const go = () => {
			if (alive && !cleanup) cleanup = initSpace(root, { projects, onExplored: setGauge });
		};
		const timer = setTimeout(go, 1500);
		document.fonts.load('27px VT323', 'A').then(go, go);
		return () => {
			alive = false;
			clearTimeout(timer);
			cleanup?.();
			release();
		};
	});
</script>

<Seo title="Projects" description="{SITE_NAME}의 프로젝트 모음" />

<!-- design/Projects.html 마크업 그대로. 목록(#idx)과 상세(#pn) 내용은 space.ts가 채운다 -->
<div class="st" bind:this={root}>
	<h1>Projects</h1>
	<canvas id="sky" aria-hidden="true"></canvas>
	<canvas id="ico" aria-hidden="true"></canvas>
	<!-- svelte-ignore a11y_no_noninteractive_tabindex (목업 그대로: 방향키로 둘러보는 캔버스) -->
	<canvas
		id="lo"
		tabindex="0"
		aria-label="우주에 떠 있는 프로젝트 폴더들. 방향키로 둘러보고 +, - 키로 확대·축소합니다. LIST 버튼에서 프로젝트를 골라 열 수 있습니다."
	></canvas>
	<canvas id="hi" aria-hidden="true"></canvas>
	<p class="hint" id="hint"></p>
	<div class="idx" id="idx"></div>
	<div class="zm">
		<button type="button" id="ls" aria-expanded="false">LIST</button>
		<button type="button" id="hm" aria-label="처음 시점으로 되돌리기" title="처음 시점으로 되돌리기">
			<svg width="24" height="22" viewBox="0 0 11 10" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"
				><path
					d="M3 0h1v1H3zM2 1h2v1H2zM1 2h8v1H1zM0 3h10v1H0zM1 4h2v1H1zM8 4h3v1H8zM2 5h1v1H2zM9 5h2v1H9zM9 6h2v1H9zM8 7h3v1H8zM2 8h8v1H2zM2 9h7v1H2z"
				/></svg
			>
		</button>
		<div class="gp">
			<button type="button" id="zo" aria-label="축소">-</button>
			<!-- space.ts가 마지막 자식(span)에 배율을 쓴다 -->
			<div class="lv" id="lv" aria-live="polite"><i></i><i></i><i></i><span></span></div>
			<button type="button" id="zi" aria-label="확대">+</button>
		</div>
	</div>
	<button type="button" class="nv nx" data-d="0" aria-label="닫기">X</button>
	<button type="button" class="nv np" data-d="-1" aria-label="이전 프로젝트">&lt;</button>
	<button type="button" class="nv nn" data-d="1" aria-label="다음 프로젝트">&gt;</button>
	<section class="pn" id="pn" aria-live="polite">
		<!-- svelte-ignore a11y_missing_content (space.ts가 제목을 타이핑한다) -->
		<h2></h2>
		<div class="mt m1"></div>
		<p></p>
		<div class="lb">STACK</div>
		<div class="mt m2"></div>
		<div class="go"></div>
	</section>
</div>

<style>
	/* design/Projects.html 의 Projects 전용 스타일 (클래스·id 이름 그대로). 색·폰트는 프로젝트 토큰으로 바꿨다.
	   space.ts가 넣는 요소에도 걸리도록 루트(.st) 아래 :global 블록으로 감쌌다. */
	.st {
		position: relative;
		flex: 1;
		min-height: 0;
		margin: 0 calc(-1 * var(--spacing-gutter));
		overflow: hidden;
	}

	.st :global {
		button {
			cursor: pointer;
		}
		canvas {
			position: absolute;
			inset: 0;
			width: 100%;
			height: 100%;
			display: block;
		}
		#sky,
		#lo {
			image-rendering: pixelated;
		}
		#lo {
			cursor: grab;
			touch-action: none;
			outline: none;
		}
		#lo.p {
			cursor: pointer;
		}
		#lo.g {
			cursor: grabbing;
		}
		#hi {
			pointer-events: none;
		}
		h1 {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
		.hint {
			position: absolute;
			left: var(--spacing-gutter);
			bottom: 26px;
			margin: 0;
			pointer-events: none;
			background: var(--color-bg);
			padding: 0 6px;
			font: 15px/1.65 var(--font-body);
			animation: prj-hb 1.6s steps(1) infinite;
		}

		/* ── 오른쪽 아래: 목록·처음 시점·배율 ── */
		.zm {
			position: absolute;
			right: var(--spacing-gutter);
			bottom: 20px;
			display: flex;
			gap: 10px;
			align-items: stretch;
			font: 30px/1 var(--font-vt);
		}
		.zm button {
			min-width: 48px;
			height: 48px;
			padding: 0 12px;
			border: 3px solid var(--color-lcd);
			background: var(--color-bg);
			display: grid;
			place-items: center;
		}
		.zm button:hover,
		.zm button[aria-expanded='true'] {
			background: var(--color-lcd);
			color: var(--color-bg);
		}
		.zm button[aria-disabled='true'] {
			border-color: var(--color-lcd-line);
			color: var(--color-lcd-line);
			background: var(--color-bg);
		}
		.lv {
			display: flex;
			align-items: center;
			gap: 5px;
			font-size: 26px;
		}
		.lv i {
			width: 9px;
			height: 22px;
			border: 2px solid var(--color-lcd);
		}
		.lv i.on {
			background: var(--color-lcd);
		}
		.lv span {
			margin-left: 5px;
			width: 2ch;
		}
		.gp {
			display: flex;
		}
		.gp .lv {
			border: solid var(--color-lcd);
			border-width: 3px 0;
			background: var(--color-bg);
			padding: 0 10px;
		}
		&.opened .hint,
		&.opened .zm {
			opacity: 0;
			visibility: hidden;
		}

		/* ── LIST ── */
		.idx {
			position: absolute;
			right: var(--spacing-gutter);
			bottom: 80px;
			width: min(460px, calc(100% - 2 * var(--spacing-gutter)));
			max-height: calc(100% - 100px);
			overflow: auto;
			background: var(--color-bg);
			border: 3px solid var(--color-lcd);
			display: none;
		}
		.idx.on {
			display: block;
		}
		.idx button {
			display: grid;
			grid-template-columns: 2.4ch minmax(0, 1fr) auto;
			gap: 12px;
			width: 100%;
			min-height: 46px;
			align-items: center;
			text-align: left;
			padding: 0 14px;
			font: 26px/1 var(--font-vt);
		}
		.idx span:last-child {
			font-size: 20px;
		}
		@media (max-width: 760px) {
			.idx button {
				font-size: 22px;
				gap: 10px;
				padding: 0 10px;
			}
			.idx span:last-child {
				font-size: 18px;
			}
		}
		.idx button + button {
			border-top: 2px dashed var(--color-lcd-line);
		}
		.idx button:hover,
		.idx button:focus-visible {
			background: var(--color-lcd);
			color: var(--color-bg);
		}

		/* ── 열린 프로젝트: 닫기·이전·다음, 상세 ── */
		.nv {
			position: absolute;
			z-index: 2;
			width: 52px;
			height: 52px;
			display: grid;
			place-items: center;
			font: 48px/1 var(--font-vt);
			visibility: hidden;
		}
		&.opened .nv {
			visibility: visible;
		}
		.nv:active {
			background: var(--color-lcd);
			color: var(--color-bg);
		}
		@media (hover: hover) {
			.nv:hover {
				background: var(--color-lcd);
				color: var(--color-bg);
			}
		}
		.nx {
			left: var(--spacing-gutter);
			top: 18px;
		}
		.np,
		.nn {
			top: 50%;
			margin-top: -26px;
		}
		.np {
			left: var(--spacing-gutter);
		}
		.nn {
			right: var(--spacing-gutter);
		}
		.pn {
			position: absolute;
			right: calc(var(--spacing-gutter) + 76px);
			top: 50%;
			width: min(42%, 560px);
			transform: translateY(-50%);
			visibility: hidden;
		}
		&.opened .pn {
			visibility: visible;
		}
		.pn h2 {
			margin: 0 0 18px;
			font: 400 clamp(18px, 2.1vw, 30px) / 1.4 var(--font-px);
			color: var(--color-lcd-bright);
			overflow-wrap: anywhere;
			min-height: 1.4em;
		}
		.pn h2::after {
			content: '';
			display: inline-block;
			width: 0.8em;
			height: 1em;
			background: var(--color-lcd-bright);
			margin-left: 0.2em;
			vertical-align: -0.1em;
			animation: prj-cu 0.8s steps(1) infinite;
		}
		.pn p {
			margin: 0 0 18px;
			font: 15px/1.65 var(--font-body);
			word-break: keep-all;
			max-width: 34em;
		}
		.mt {
			display: flex;
			flex-wrap: wrap;
			gap: 8px;
			margin-bottom: 18px;
			font: 24px/1 var(--font-vt);
		}
		.mt span {
			border: 2px solid var(--color-lcd);
			padding: 4px 10px 5px;
			background: var(--color-bg);
		}
		.mt .s {
			background: var(--color-lcd);
			color: var(--color-bg);
		}
		.go {
			display: flex;
			flex-wrap: wrap;
			gap: 12px;
			font: 30px/1 var(--font-vt);
			margin-top: 26px;
		}
		.go:empty {
			display: none;
		}
		.go a {
			min-height: 48px;
			padding: 0 16px;
			border: 3px solid var(--color-lcd);
			display: flex;
			align-items: center;
			background: var(--color-lcd);
			color: var(--color-bg);
		}
		.go a:hover {
			background: var(--color-lcd-bright);
			border-color: var(--color-lcd-bright);
		}
		.lb {
			font: 24px/1 var(--font-vt);
			color: var(--color-lcd-mid);
			margin-bottom: 8px;
		}

		@media (max-width: 760px) {
			.pn {
				left: var(--spacing-gutter);
				right: var(--spacing-gutter);
				width: auto;
				top: 47%;
				transform: none;
			}
			.pn h2 {
				font-size: 17px;
				margin-bottom: 12px;
			}
			.pn p {
				margin-bottom: 12px;
			}
			.mt {
				font-size: 21px;
				margin-bottom: 12px;
			}
			.lb {
				display: none;
			}
			.go {
				margin-top: 14px;
				font-size: 26px;
				gap: 8px;
			}
			.go a {
				padding: 0 12px;
			}
			.nx {
				top: 12px;
			}
			.np,
			.nn {
				top: 25%;
			}
			.hint {
				left: 0;
				right: 0;
				bottom: 76px;
				margin: auto;
				width: max-content;
			}
			.zm {
				left: var(--spacing-gutter);
				bottom: 14px;
				justify-content: space-between;
			}
			.idx {
				bottom: 72px;
			}
		}
		@media (max-width: 760px) and (max-height: 760px) {
			.pn {
				top: auto;
				bottom: 14px;
			}
			.np,
			.nn {
				top: 21%;
			}
		}
	}

	@keyframes -global-prj-hb {
		65% {
			opacity: 0;
		}
	}
	@keyframes -global-prj-cu {
		50% {
			opacity: 0;
		}
	}
</style>
