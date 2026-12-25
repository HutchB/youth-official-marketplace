/**
 * 「功能开放」默认值的纯变换：由一次读到的 features 算出要 PATCH 回去的请求体。
 *
 * 单独成文件是为了可测：真正的写请求依赖后端会话与运行中的进程，而这段规则
 * （保留其余开关、去掉回执字段、强制开三项）不该跟着一起被测不了。
 */

/** 本地桌面实例应当至少开着的三项。团队与电商需要云端基础设施，保持画布默认关闭。 */
const LOCAL_DEFAULTS: Record<string, boolean> = {
	imageWorkbenchEnabled: true,
	videoWorkbenchEnabled: true,
	frontendModelsEnabled: true,
};

/**
 * 必须在现有值的基础上改，不能另发一份只有三项的对象：PATCH 的 body 会整体覆盖
 * 结构体，漏掉的开关会被写成零值（例如把短剧/任务中心一起关掉）。
 * `configured/updatedBy/updatedAt` 是回执字段而不是请求字段，要去掉。
 */
export function seededFeatureRequest(
	features: Record<string, unknown> & { configured?: boolean },
): Record<string, unknown> {
	const next: Record<string, unknown> = { ...features, ...LOCAL_DEFAULTS };
	delete next.configured;
	delete next.updatedBy;
	delete next.updatedAt;
	return next;
}
