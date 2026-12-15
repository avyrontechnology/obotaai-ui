import { z } from "zod";

/** Zod mirror of voiceai/voiceai/modules/chat/{schemas,constants}.py. Keep in sync.
 *
 *  Turn request, history rows, and the SSE terminal sentinel for the HTTP
 *  chat endpoint (specs 0038 + 0039).
 */

export const SSE_DONE_MARKER = "[DONE]";
export const SESSION_ID_HEADER = "x-session-id";

/** SSE `event:` line values (spec 0038 Phase D) — each frame's `data:` line
 *  is one JSON object shaped per type: `token` carries `text`; `tool_call`/
 *  `tool_result` carry `tool_id`/`call_id` (+ `success`/`summary` on result);
 *  `error` carries `message`; `done` carries nothing.
 */
export const SSE_EVENT_TOKEN = "token";
export const SSE_EVENT_TOOL_CALL = "tool_call";
export const SSE_EVENT_TOOL_RESULT = "tool_result";
export const SSE_EVENT_ERROR = "error";
export const SSE_EVENT_DONE = "done";

export const postChatBodySchema = z.object({
  session_id: z.string().min(1).optional(),
  message: z.string().min(1),
});
export type PostChatBody = z.infer<typeof postChatBodySchema>;

export const chatToolCallSchema = z.object({
  id: z.string().min(1),
  tool_id: z.string().min(1),
  arguments: z.record(z.unknown()).default({}),
});
export type ChatToolCall = z.infer<typeof chatToolCallSchema>;

export const chatMessageSchema = z.object({
  role: z.enum(["user", "assistant", "tool"]),
  content: z.string(),
  tool_calls: z.array(chatToolCallSchema).nullable().optional(),
  tool_call_id: z.string().nullable().optional(),
  ts: z.string(),
});
export type ChatMessage = z.infer<typeof chatMessageSchema>;

export const chatSessionSchema = z.object({
  session_id: z.string().min(1),
  agent_id: z.string().min(1),
  messages: z.array(chatMessageSchema).default([]),
});
export type ChatSession = z.infer<typeof chatSessionSchema>;

export const chatHistorySchema = z.array(chatSessionSchema);
export type ChatHistory = z.infer<typeof chatHistorySchema>;
