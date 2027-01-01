<script lang="ts">
	import './layout.css';
	import TabHeader from '#lib/components/TabHeader.svelte';
	import StatusFooter from '#lib/components/StatusFooter.svelte';
	import MsgDialog from '#lib/components/MsgDialog.svelte';
	import { page } from '$app/state';
	import { provideStatus } from '#lib/status.svelte.ts';
	import { SITE_NAME } from '#lib/site.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	provideStatus();
</script>

<svelte:head>
	<!-- 파비콘: static/favicon.ico(16·32·48px). 앱 아이콘·manifest: static/icons/ -->
	<link rel="icon" href="/favicon.ico" sizes="any" />
	<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
	<link rel="manifest" href="/icons/site.webmanifest" />
	<meta name="theme-color" content="#0a1206" />
	<!-- RSS 자동 발견 -->
	<link rel="alternate" type="application/rss+xml" title={SITE_NAME} href="/rss.xml" />
</svelte:head>

<div
	class="lcd flex min-h-dvh flex-col overflow-x-clip px-gutter pb-px"
	class:fit={page.data.fitScreen}
>
	<!-- .hdr: About 페이지는 이 요소를 sticky로 쓰고 높이를 장면 위치 계산(--hh)에 쓴다 -->
	<div class="hdr" class:sticky={page.data.headerSticky}><TabHeader /></div>
	<main class="flex flex-1 flex-col">
		{@render children()}
	</main>
	<StatusFooter />
	<!-- 메시지 대화상자: 헤더에 편지 아이콘이 보이는 페이지(page.data.msg)에만 -->
	{#if page.data.msg}<MsgDialog />{/if}
</div>

<style>
	/* Projects: 헤더부터 푸터까지 한 화면. 남는 높이는 main이 차지한다 */
	.fit {
		height: 100dvh;
		min-height: 640px;
		overflow: hidden;
	}
	.fit > main {
		min-height: 0;
	}
	/* About 목업의 .hdr: 스크롤해도 탭 헤더가 위에 붙어 있다 */
	.hdr.sticky {
		position: sticky;
		top: 0;
		z-index: 19;
		background: var(--color-bg);
	}
</style>
