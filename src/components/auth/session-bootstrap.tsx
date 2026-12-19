"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { isOnboardingPath } from "@/lib/auth-routes";
import { authKeys, bootstrapSession } from "@/services/auth";

/**
 * Console-core auth/RBAC/wallet migration, Phase 7: the in-memory access
 * token (`src/lib/auth-token.ts`) is lost on every reload by design, so
 * something has to re-mint one from the httponly refresh cookie before any
 * `Authorization`-bearing request fires. Mounted once at the app root
 * (`Providers`) — a no-op render, not a gate: pages render immediately and
 * `useSession()`'s own `/auth/me` call still resolves the visible session
 * state exactly as it does today, cookie or token.
 */
export function SessionBootstrap() {
  const queryClient = useQueryClient();
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    if (typeof window !== "undefined" && isOnboardingPath(window.location.pathname)) {
      ran.current = true;
      return;
    }
    ran.current = true;
    void bootstrapSession().then((me) => {
      if (me) queryClient.setQueryData(authKeys.session, me);
    });
  }, [queryClient]);

  return null;
}
