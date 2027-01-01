import type { PageLoad } from './$types';

// 헤더부터 푸터까지 한 화면에 (레이아웃의 .fit), 헤더의 편지 아이콘 (안 읽은 메시지 수)
export const load: PageLoad = () => ({ fitScreen: true, msg: 1 });
