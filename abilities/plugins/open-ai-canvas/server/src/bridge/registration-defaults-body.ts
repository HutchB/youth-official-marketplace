/**
 * 本机注册的纯规则：由公开的 /api/auth/settings 回执算出该补什么。
 *
 * 单独成文件是为了可测——真正的 PATCH 需要管理员会话，而这条判据不该跟着一起
 * 依赖运行中的后端才能验证。
 */

/** PATCH /api/admin/settings/registration 的请求体（省略的字段保持原值）。 */
export interface RegistrationPatch {
	enabled: boolean;
	emailRequired?: boolean;
	emailVerificationRequired?: boolean;
}

/**
 * 画布 registrationSettingValue.verificationRequired() 在字段缺失时按 true 处理，
 * 而开启验证前会检查 availableRegistrationMethods；没有邮件/短信通道时直接拒绝。
 * 桌面实例没有邮件服务，沿用「必须验证」等于注册不可用。
 */
export function registrationPatchFor(settings: Record<string, unknown>): RegistrationPatch | null {
	const verificationUsable =
		settings.smsAndEmailRegistration === true || settings.emailEnabled === true || settings.smsLogin === true;
	if (settings.registrationEnabled === true && (verificationUsable || settings.emailVerificationRequired !== true)) {
		return null;
	}
	return {
		enabled: true,
		...(settings.emailRequired === true ? { emailRequired: false } : {}),
		emailVerificationRequired: false,
	};
}
