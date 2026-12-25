import type { ConversationMessage } from "@vetta-org/plugin-sdk";

/**
 * Mirror of the main conversation, built from the host's event stream.
 *
 * The host gives plugins events, not a transcript:
 *
 * - `message-added` — one complete message. Assistant messages arrive here only at
 *   `done`, i.e. when the turn ends.
 * - `message-updated` — a text delta of the reply that is *still being generated*.
 * - `UserPromptSubmit` (agent hook) — the user prompt that started the turn. The
 *   conversation event stream carries no user message at all, so without this hook
 *   the mirror would hold assistant turns with nothing to answer.
 *
 * Two failure modes this exists to avoid, both observed:
 *
 * 1. Deltas dropped because no assistant message precedes them. The reply is only
 *    added at `done`, so every delta lands while the last known message is the user
 *    prompt — the old code discarded them and the side chat "saw nothing" while the
 *    agent was visibly working.
 * 2. Streamed text counted twice. Keeping deltas in the message list and then adding
 *    the full message at `done` doubles the reply. Deltas therefore live in a separate
 *    `pending` buffer that is discarded the moment the authoritative message arrives.
 */
export interface TranscriptMirror {
	apply(event: { type: string } & Record<string, unknown>): void;
	/** Records the user prompt of a turn; `turnId` keeps replays from duplicating it. */
	applyPrompt(turnId: string, prompt: string): void;
	messages(): ConversationMessage[];
}

interface Pending {
	text: string;
}

const LIVE_ID = "side-chat:live";

export function createTranscriptMirror(): TranscriptMirror {
	let conversationId: string | null = null;
	let messages: ConversationMessage[] = [];
	let pending: Pending | null = null;
	let lastTurnId: string | null = null;

	const reset = (): void => {
		messages = [];
		pending = null;
		lastTurnId = null;
	};

	return {
		apply(event) {
			if (event.type === "conversation-changed") {
				const next = (event.conversation as { id?: string | null } | undefined)?.id ?? null;
				// A different session: its history belongs to another context.
				if (next !== conversationId) {
					conversationId = next;
					reset();
				}
				return;
			}
			if (event.type === "turn-start") {
				// A leftover buffer belongs to a turn that ended without a `done` (abort).
				pending = null;
				return;
			}
			if (event.type === "message-added") {
				const message = event.message as ConversationMessage | undefined;
				if (!message) return;
				if (message.role === "assistant") pending = null;
				const index = messages.findIndex((entry) => entry.id === message.id);
				messages = index >= 0 ? messages.map((entry) => (entry.id === message.id ? message : entry)) : [...messages, message];
				return;
			}
			if (event.type === "message-updated") {
				const delta = typeof event.delta === "string" ? event.delta : "";
				if (!delta) return;
				pending = { text: (pending?.text ?? "") + delta };
			}
		},
		applyPrompt(turnId, prompt) {
			const text = prompt.trim();
			if (!text || turnId === lastTurnId) return;
			lastTurnId = turnId;
			// The reply of the previous turn is authoritative by now; a live buffer that
			// survived an abort would otherwise be attributed to this new turn.
			pending = null;
			messages = [...messages, { id: `side-chat:prompt:${turnId}`, role: "user", text, timestamp: Date.now() }];
		},
		messages() {
			if (!pending?.text) return messages;
			return [...messages, { id: LIVE_ID, role: "assistant", text: pending.text, timestamp: Date.now() }];
		},
	};
}
