// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		// interface Locals {}
		interface PageData {
			/** 헤더 오른쪽 편지 아이콘 배지에 띄울 안 읽은 메시지 수. 있으면 레이아웃이 메시지 대화상자도 넣는다 (Home, Posts, Projects, About) */
			msg?: number;
			/** true면 탭 헤더가 스크롤해도 위에 붙어 있다 (About 목업의 .hdr). 프리렌더 HTML에도 반영되도록 page data로 넘긴다 */
			headerSticky?: boolean;
			/** true면 헤더부터 푸터까지 한 화면(100dvh, 최소 640px)에 들어온다 (Projects) */
			fitScreen?: boolean;
		}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
