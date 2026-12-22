import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { consoleApiClient } from "@/lib/console-api-client";
import { setAccessToken } from "@/lib/auth-token";
import {
  authEventListSchema,
  authMeSchema,
  inviteListSchema,
  loginResultSchema,
  userListSchema,
  userSchema,
  wsTicketSchema,
  type AcceptInviteInput,
  type AuthMe,
  type ChangePasswordInput,
  type InviteInput,
  type LoginInput,
  type LoginResult,
  type Role,
  type SignupInput,
} from "@/lib/schemas/auth";

/** Shared by every mutation that mints a fresh token pair: stash the access
 *  token in memory (Phase 7) and hand back the `{user, scopes}` shape the
 *  session cache and callers already expect. */
function captureLoginResult(raw: unknown): AuthMe {
  const result: LoginResult = loginResultSchema.parse(raw);
  setAccessToken(result.access_token);
  const { user, scopes } = result;
  return { user, scopes };
}

/** Silent session bootstrap (Phase 7): re-mints an access token from the
 *  still-standing httponly refresh cookie on page load, so a reload doesn't
 *  lose the in-memory token. A 401 here just means "not logged in" — never
 *  redirect or throw for it, unlike `apiClient`'s normal 401 handling. */
export async function bootstrapSession(): Promise<AuthMe | null> {
  try {
    const raw = await apiClient<unknown>("/auth/refresh", {
      method: "POST",
      skipAuthRedirect: true,
    });
    return captureLoginResult(raw);
  } catch {
    return null;
  }
}

export const authKeys = {
  session: ["auth", "session"] as const,
  users: ["auth", "users"] as const,
  invites: ["auth", "invites"] as const,
  events: ["auth", "events"] as const,
};

export function useSession() {
  return useQuery({
    queryKey: authKeys.session,
    queryFn: async () => {
      const raw = await apiClient<unknown>("/auth/me");
      return authMeSchema.parse(raw) as AuthMe;
    },
    retry: false,
    staleTime: 60 * 1000,
  });
}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: LoginInput) => {
      const tokenRaw = await consoleApiClient<{ access_token: string; token_type: string }>(
        "/do_login?svc_name=obotaai",
        {
          method: "POST",
          skipAuthRedirect: true,
          body: JSON.stringify({
            credential: input.email.trim().toLowerCase(),
            password: input.password,
          }),
        }
      );
      setAccessToken(tokenRaw.access_token);
      const meRaw = await apiClient<unknown>("/auth/me", { skipAuthRedirect: true });
      return authMeSchema.parse(meRaw) as AuthMe;
    },
    onSuccess: (me) => {
      queryClient.setQueryData(authKeys.session, me);
      queryClient.invalidateQueries();
    },
  });
}

export function useSignup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: SignupInput) => {
      // `confirm` is a client-side repeat check; the API takes password only.
      const { confirm, ...payload } = input;
      void confirm;
      const raw = await apiClient<unknown>("/auth/signup", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      // The backend answers the same {user, scopes, access_token, ...} shape
      // as login/accept, not a flat user — this used to parse against
      // userSchema directly, which would reject every real signup response.
      return captureLoginResult(raw);
    },
    onSuccess: (me) => {
      queryClient.setQueryData(authKeys.session, me);
      queryClient.invalidateQueries();
    },
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await apiClient<unknown>("/auth/logout", { method: "POST" });
    },
    onSuccess: () => {
      setAccessToken(null);
      queryClient.setQueryData(authKeys.session, null);
      queryClient.clear();
      window.location.replace("/login");
    },
  });
}

export function useUsers(enabled = true) {
  return useQuery({
    queryKey: authKeys.users,
    queryFn: async () => {
      const raw = await apiClient<unknown>("/auth/users");
      return userListSchema.parse(raw).users;
    },
    enabled,
  });
}

export function useInviteUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: InviteInput) => {
      const raw = await apiClient<unknown>("/auth/invite", {
        method: "POST",
        body: JSON.stringify(input),
      });
      return raw as { invite_id: string; email: string; role: Role; token: string; expires_at: string };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: authKeys.invites });
    },
  });
}

export function useInvites(enabled = true) {
  return useQuery({
    queryKey: authKeys.invites,
    queryFn: async () => {
      const raw = await apiClient<unknown>("/auth/invites");
      return inviteListSchema.parse(raw).invites;
    },
    enabled,
  });
}

export function useAcceptInvite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: AcceptInviteInput) => {
      const { token, name, password } = input;
      const raw = await apiClient<unknown>("/auth/accept", {
        method: "POST",
        body: JSON.stringify({ token, name, password }),
      });
      return captureLoginResult(raw);
    },
    onSuccess: (me) => {
      queryClient.setQueryData(authKeys.session, me);
      queryClient.invalidateQueries();
    },
  });
}

export function useSetUserRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, role }: { id: string; role: Role }) => {
      const raw = await apiClient<unknown>(`/auth/users/${id}/role`, {
        method: "PUT",
        body: JSON.stringify({ role }),
      });
      return userSchema.parse(raw);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: authKeys.users });
    },
  });
}

export function useDeleteUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await apiClient<unknown>(`/auth/users/${id}`, { method: "DELETE" });
      return id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: authKeys.users });
    },
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: async (input: ChangePasswordInput) => {
      const { current_password, new_password } = input;
      await apiClient<unknown>("/auth/password", {
        method: "PUT",
        body: JSON.stringify({ current_password, new_password }),
      });
    },
  });
}

export async function fetchWsTicket(): Promise<string> {
  const raw = await apiClient<unknown>("/auth/ws-ticket", { method: "POST" });
  return wsTicketSchema.parse(raw).ticket;
}

export function useAuthEvents(enabled = true) {
  return useQuery({
    queryKey: authKeys.events,
    queryFn: async () => {
      const raw = await apiClient<unknown>("/auth/events");
      return authEventListSchema.parse(raw).events;
    },
    enabled,
  });
}
