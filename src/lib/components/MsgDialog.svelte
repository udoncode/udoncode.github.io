<script lang="ts">
	import { afterNavigate } from '$app/navigation';

	// 헤더 편지 아이콘·홈의 WINDOW(<label for="msg-toggle">)가 이 숨은 체크박스를 켜서 대화상자를 연다.
	// 루트 레이아웃이 page.data.msg가 있는 페이지(Home, Posts, Projects, About)에만 넣는다.
	let toggle: HTMLInputElement;

	// 열어 둔 채 다른 페이지로 옮기면 닫는다 (레이아웃에 있어서 페이지를 옮겨도 그대로 남기 때문)
	afterNavigate(() => {
		if (toggle) toggle.checked = false;
	});
</script>

<input bind:this={toggle} class="hid" type="checkbox" id="msg-toggle" aria-label="메시지 열기" />

<div class="dlg">
	<div class="dp">
		<p class="font-px" style:font-size="14px">Hey there!</p>
		<p class="note">
			방문해줘서 고마워요. 여긴 배운 것들을 차곡차곡 남겨두는 개인 공간이에요. 천천히 구경하다 가세요 :)
		</p>
		<p class="bye font-px">
			Take care, bye
			<svg
				width="20"
				height="17"
				viewBox="0 0 7 6"
				fill="currentColor"
				shape-rendering="crispEdges"
				aria-hidden="true"
				><path d="M1 0H3V1H4V0H6V1H7V3H6V4H5V5H4V6H3V5H2V4H1V3H0V1H1Z" /></svg
			>
		</p>
		<label class="btn font-vt" for="msg-toggle">close</label>
	</div>
</div>

<style>
	.hid {
		position: absolute;
		opacity: 0;
		width: 1px;
		height: 1px;
	}

	/* ── 메시지 대화상자 (헤더의 편지 아이콘 / 홈 본문의 WINDOW로 연다) ──
	   화면 기준(fixed)으로 덮는다: Posts·About처럼 긴 페이지에서도 지금 보는 화면 가운데에 뜬다.
	   z 39: About의 sticky 헤더(19)·장면(≤30)보다 위, 화면 전체 스캔라인·비네트(.lcd::after, 40)보다 아래 */
	.dlg {
		display: none;
		position: fixed;
		inset: 0;
		z-index: 39;
		background: rgb(10 18 6 / 0.88);
		align-items: center;
		justify-content: center;
		padding: 20px;
	}
	#msg-toggle:checked ~ .dlg {
		display: flex;
	}
	.dp {
		background: var(--color-bg);
		border: 3px solid var(--color-lcd);
		max-width: 520px;
		padding: 26px;
		display: flex;
		flex-direction: column;
		gap: 16px;
		animation: pop 0.3s steps(3) both;
	}
	.dp p {
		margin: 0;
	}
	.note {
		font-weight: 400;
		font-size: 15px;
		line-height: 2;
	}
	.bye {
		font-size: 12px;
		display: flex;
		gap: 10px;
		align-items: center;
	}
	.btn {
		align-self: flex-start;
		display: inline-flex;
		align-items: center;
		min-height: var(--spacing-tap);
		padding: 0 18px;
		border: 3px solid var(--color-lcd);
		font-size: 26px;
		cursor: pointer;
	}
	.btn:hover {
		background: var(--color-lcd);
		color: var(--color-bg);
	}

	@keyframes pop {
		from {
			transform: scale(0.6);
			opacity: 0;
		}
	}
</style>
