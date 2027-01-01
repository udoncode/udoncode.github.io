// src/projects/*.md 의 머리말(metadata)만 빌드 때 정적으로 읽어 프로젝트 목록을 만든다.
// 머리말: title, tab(1배 줌용 짧은 이름), status, type, stack(문자열 배열, 비었으면 []), description, order(정수)
//   생략 가능: url(OPEN 링크), source(SOURCE 링크)
// 값이 잘못되면 파일 이름과 함께 오류를 내서 빌드를 멈춘다.
// ?meta는 src/lib/posts.ts와 같은 플러그인(src/lib/markdown/post-meta-plugin.ts)을 쓴다.

/** IN PROGRESS: 만드는 중, COMPLETED: 끝냄, LIVE: 운영 중 */
export const PROJECT_STATUSES = ['IN PROGRESS', 'COMPLETED', 'LIVE'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export type Project = {
	slug: string; // 파일 이름에서 .md를 뗀 것
	title: string;
	tab: string;
	status: ProjectStatus;
	type: string;
	stack: string[];
	description: string;
	order: number;
	url: string | null;
	source: string | null;
};

const REQUIRED = ['title', 'tab', 'status', 'type', 'stack', 'description', 'order'] as const;

type Meta = Partial<Record<(typeof REQUIRED)[number] | 'url' | 'source', unknown>>;

const files = import.meta.glob('/src/projects/*.md', {
	query: '?meta',
	import: 'metadata',
	eager: true
}) as Record<string, Meta | undefined>;

const isStatus = (v: unknown): v is ProjectStatus =>
	(PROJECT_STATUSES as readonly unknown[]).includes(v);

function toProject(path: string, meta: Meta = {}): Project {
	const slug = path.split('/').pop()!.replace(/\?meta$/, '').replace(/\.md$/, '');
	const file = `src/projects/${slug}.md`;
	for (const key of REQUIRED) {
		const v = meta[key];
		// order: 0과 stack: []는 값이 있는 것으로 본다.
		if (v == null || (typeof v === 'string' && !v.trim())) {
			throw new Error(`${file}: 머리말에 ${key} 값이 없습니다.`);
		}
	}
	const { status, stack, order } = meta;
	if (!isStatus(status)) {
		throw new Error(
			`${file}: status '${status}'는 쓸 수 없습니다 (${PROJECT_STATUSES.join(' | ')} 중 하나).`
		);
	}
	if (!Array.isArray(stack)) {
		throw new Error(`${file}: stack은 배열이어야 합니다 (예: stack: [Svelte, CSS], 없으면 []).`);
	}
	if (typeof order !== 'number' || !Number.isInteger(order)) {
		throw new Error(`${file}: order는 정수여야 합니다 (지금 값: ${order}).`);
	}
	return {
		slug,
		title: String(meta.title),
		tab: String(meta.tab),
		status,
		type: String(meta.type),
		stack: stack.map(String),
		description: String(meta.description),
		order,
		url: meta.url ? String(meta.url) : null,
		source: meta.source ? String(meta.source) : null
	};
}

/** order가 작은 것부터 정렬한 전체 프로젝트 */
export const projects: Project[] = Object.entries(files)
	.map(([path, meta]) => toProject(path, meta))
	.sort((a, b) => a.order - b.order);

// 정렬된 뒤라서 겹치는 order는 반드시 이웃한다.
projects.forEach((p, i) => {
	const prev = projects[i - 1];
	if (prev?.order === p.order) {
		throw new Error(
			`src/projects/${prev.slug}.md, src/projects/${p.slug}.md: order ${p.order}이(가) 겹칩니다.`
		);
	}
});
