import type { PageLoad } from './$types';

// 탭 헤더를 sticky로 (레이아웃의 .hdr), 헤더의 편지 아이콘 (안 읽은 메시지 수)
export const load: PageLoad = () => ({ headerSticky: true, msg: 1 });
