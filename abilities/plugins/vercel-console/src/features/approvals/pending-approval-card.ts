import type { CardDescriptor, PluginPendingToolCall } from "@vetta-org/plugin-sdk";
import { APPROVAL_CARD_TYPE } from "../../constants";

/**
 * The card shown while a request waits, before the tool call has a result. The host keeps this descriptor
 * for the whole call, so it cannot depend on arguments that are still streaming. The fixed key merges
 * several waiting requests of one message into one card.
 */
export function pendingApprovalCard(toolCall: PluginPendingToolCall): CardDescriptor | null {
	if (toolCall.toolName !== "vercel_operate") return null;
	return { type: APPROVAL_CARD_TYPE, key: "vercel-console:approval-pending", payload: {} };
}
