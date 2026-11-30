"use client";
import { createContext, useContext } from "react";
import type { SessionUser } from "../../lib/session-client";
export const SessionContext = createContext<{
  user: SessionUser | null;
  loading: boolean;
  error: string;
}>({ user: null, loading: true, error: "" });
export function useSession() {
  return useContext(SessionContext);
}
