import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, redirectToLoginOn401, throwApiError, API_BASE_URL } from "@/lib/api-client";
import {
  chatHistorySchema,
  SESSION_ID_HEADER,
  SSE_DONE_MARKER,
  SSE_EVENT_ERROR,
  SSE_EVENT_TOKEN,
  SSE_EVENT_TOOL_CALL,
  SSE_EVENT_TOOL_RESULT,
  type ChatHistory,
} from "@/lib/schemas/chat";

/** Playground text chat over the HTTP chat endpoint (specs 0038 + 0039, Phase D).
 *
 *  Follows the `voices.ts` react-query pattern. The SSE turn posts through a
 *  fetch-reader: each frame is an `event:` line naming the type plus one
 *  JSON `data:` line, until the terminal literal `data: [DONE]`. `token`
 *  frames accumulate into the reply; `tool_call`/`tool_result` frames
 *  surface through `onToolEvent` for the UI to render without blocking the
 *  reply text. The resumed/minted session id rides the `x-session-id`
 *  response header, so multi-turn continuation needs no extra round-trip.
 */

export interface ChatToolEvent {
  type: "tool_call" | "tool_result";
  toolId: string;
  callId: string;
  success?: boolean;
  summary?: string;
}

export const chatKeys = {
  all: ["chat"] as const,
  history: (agentId: string) => ["chat", "history", { agentId }] as const,
};

export function useChatHistory(agentId: string, enabled = true) {
  return useQuery({
    queryKey: chatKeys.history(agentId),
    queryFn: async (): Promise<ChatHistory> => {
      const raw = await apiClient<unknown>(`/chat/sessions?agent_id=${encodeURIComponent(agentId)}`);
      return chatHistorySchema.parse(raw);
    },
    staleTime: 30 * 1000,
    retry: false,
    enabled: enabled && agentId.length > 0,
  });
}

export interface ChatTurnResult {
  reply: string;
  /** Resumed/minted session id from the `x-session-id` header (null when
   *  the backend predates session surfacing — history stays read-only then). */
  sessionId: string | null;
}

export interface SendChatTurnInput {
  agentId: string;
  message: string;
  sessionId?: string;
  signal?: AbortSignal;
  /** Called with the accumulated reply after each frame batch (single state
   *  update per batch, not per byte) for streaming render. */
  onToken?: (replySoFar: string) => void;
  /** Called once per `tool_call`/`tool_result` frame, in order. */
  onToolEvent?: (event: ChatToolEvent) => void;
}

/** One frame's `{type, data}` — `type` is `null` for the terminal literal `data: [DONE]`. */
function parseFrame(frame: string): { type: string | null; data: string } | null {
  let type: string | null = null;
  let data: string | null = null;
  for (const line of frame.split("\n")) {
    if (line.startsWith("event:")) type = line.slice("event:".length).trim();
    else if (line.startsWith("data:")) {
      const payload = line.slice("data:".length);
      // Framing emits `data: <json>` — strip the single framing space only.
      data = payload.startsWith(" ") ? payload.slice(1) : payload;
    }
  }
  return data === null ? null : { type, data };
}

interface StreamTurnOptions {
  url: string;
  headers: Record<string, string>;
  credentials: RequestCredentials;
  onUnauthorized?: (response: Response) => void;
  signal?: AbortSignal;
  onToken?: (replySoFar: string) => void;
  onToolEvent?: (event: ChatToolEvent) => void;
}

/** Shared SSE turn: POST, then read the typed-event stream into one reply.
 *  `onUnauthorized` is the one seam callers differ on — the cookie-authed
 *  playground bounces to `/login` on a 401; the widget page (no session,
 *  no `/login` to bounce to) must not. */
async function streamChatTurn(
  { url, headers, credentials, onUnauthorized, signal, onToken, onToolEvent }: StreamTurnOptions,
  payload: Record<string, unknown>,
): Promise<ChatTurnResult> {
  const response = await fetch(url, { method: "POST", credentials, headers, body: JSON.stringify(payload), signal });
  if (!response.ok) {
    onUnauthorized?.(response);
    await throwApiError(response);
  }
  const headerSessionId = response.headers.get(SESSION_ID_HEADER);

  let reply = "";
  let streamError: string | null = null;
  const handleFrame = (frame: string): boolean => {
    const parsed = parseFrame(frame);
    if (parsed === null) return false;
    if (parsed.data === SSE_DONE_MARKER) return true;
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(parsed.data) as Record<string, unknown>;
    } catch {
      return false;
    }
    if (parsed.type === SSE_EVENT_TOKEN && typeof body.text === "string") {
      reply += body.text;
    } else if (parsed.type === SSE_EVENT_TOOL_CALL || parsed.type === SSE_EVENT_TOOL_RESULT) {
      onToolEvent?.({
        type: parsed.type,
        toolId: typeof body.tool_id === "string" ? body.tool_id : "",
        callId: typeof body.call_id === "string" ? body.call_id : "",
        success: typeof body.success === "boolean" ? body.success : undefined,
        summary: typeof body.summary === "string" ? body.summary : undefined,
      });
    } else if (parsed.type === SSE_EVENT_ERROR && typeof body.message === "string") {
      streamError = body.message;
    }
    return false;
  };

  const body = response.body;
  if (body) {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      // One state update per frame batch, not per byte: accumulate the
      // chunk, then split and append.
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split("\n\n");
      buffer = frames.pop() ?? "";
      let finished = false;
      for (const frame of frames) {
        if (handleFrame(frame)) finished = true;
      }
      if (finished) {
        try {
          reader.cancel();
        } catch {
          /* already closed */
        }
        break;
      }
      onToken?.(reply);
    }
  }
  if (streamError) throw new Error(streamError);
  return { reply, sessionId: headerSessionId };
}

/** POST one turn and stream the reply over the authenticated (cookie) chat
 *  endpoint. Exported for tests (mocked fetch). */
export async function postChatTurn({
  agentId,
  message,
  sessionId,
  signal,
  onToken,
  onToolEvent,
}: SendChatTurnInput): Promise<ChatTurnResult> {
  return streamChatTurn(
    {
      url: `${API_BASE_URL}/chat/${encodeURIComponent(agentId)}`,
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      onUnauthorized: redirectToLoginOn401,
      signal,
      onToken,
      onToolEvent,
    },
    sessionId ? { session_id: sessionId, message } : { message },
  );
}

export interface SendWidgetChatTurnInput {
  agentId: string;
  secret: string;
  message: string;
  sessionId?: string;
  signal?: AbortSignal;
  onToken?: (replySoFar: string) => void;
  onToolEvent?: (event: ChatToolEvent) => void;
}

/** POST one turn over the public widget chat endpoint (spec 0038 Phase E):
 *  authenticated by `secret` alone in a header, never a cookie — so, unlike
 *  `postChatTurn`, a 401 here means "invalid/revoked secret", not "signed
 *  out of the console", and must never bounce the embed to `/login`. */
export async function postWidgetChatTurn({
  agentId,
  secret,
  message,
  sessionId,
  signal,
  onToken,
  onToolEvent,
}: SendWidgetChatTurnInput): Promise<ChatTurnResult> {
  return streamChatTurn(
    {
      url: `${API_BASE_URL}/public/widget/chat/${encodeURIComponent(agentId)}`,
      headers: { "Content-Type": "application/json", "X-Widget-Secret": secret },
      credentials: "omit",
      signal,
      onToken,
      onToolEvent,
    },
    sessionId ? { session_id: sessionId, message } : { message },
  );
}

/** Blank-message probe: the endpoint exists when this is anything but 404
 *  (blank fails the service guard with 400 without writing a session or
 *  touching the LLM). Network failures answer false — the caller falls back
 *  to the legacy WS text-frame path, which surfaces backend reachability. */
export async function probeChatEndpoint(agentId: string): Promise<boolean> {
  try {
    const response = await fetch(`${API_BASE_URL}/chat/${encodeURIComponent(agentId)}`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: " " }),
    });
    if (response.status === 401) redirectToLoginOn401(response);
    await response.body?.cancel?.().catch(() => undefined);
    return response.status !== 404;
  } catch {
    return false;
  }
}

export function useSendChatTurn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: SendChatTurnInput): Promise<ChatTurnResult> => postChatTurn(input),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: chatKeys.history(variables.agentId) });
    },
  });
}
