/**
 * 本机注册补丁规则：注册开着但发不出验证码时，必须把「邮箱验证」关掉。
 *
 * 画布 registrationSettingValue.verificationRequired() 在字段缺失时按 true 处理，而
 * 开启验证前会检查 availableRegistrationMethods；没有邮件/短信通道时直接拒绝。桌面
 * 实例没有邮件服务，所以沿用「必须验证」的默认值等于注册不可用。
 */
import { describe, expect, it } from "vitest";
import { registrationPatchFor } from "../../server/src/bridge/registration-defaults-body.ts";

describe("registrationPatchFor", () => {
	it("turns verification off when no email or sms channel exists", () => {
		const patch = registrationPatchFor({
			registrationEnabled: true,
			emailVerificationRequired: true,
			smsAndEmailRegistration: false,
			emailEnabled: false,
			smsLogin: false,
			emailRequired: true,
		});
		expect(patch).toMatchObject({
			enabled: true,
			emailVerificationRequired: false,
			emailRequired: false,
		});
	});

	it("leaves a working configuration alone", () => {
		expect(
			registrationPatchFor({
				registrationEnabled: true,
				emailVerificationRequired: true,
				emailEnabled: true,
			}),
		).toBeNull();
		expect(
			registrationPatchFor({
				registrationEnabled: true,
				emailVerificationRequired: false,
			}),
		).toBeNull();
	});

	it("enables registration when it is off", () => {
		expect(registrationPatchFor({ registrationEnabled: false, emailVerificationRequired: false })).toMatchObject({
			enabled: true,
		});
	});
});
