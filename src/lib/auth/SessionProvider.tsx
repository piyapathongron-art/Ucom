"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { AppSession, UserRole } from "./getServerSession";

export type { AppSession, UserRole };

export const SessionContext = createContext<AppSession | null>(null);

export function SessionProvider({
  session,
  children,
}: {
  session: AppSession;
  children: ReactNode;
}) {
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}

export function useSession(): AppSession {
  const session = useContext(SessionContext);
  if (!session) {
    throw new Error("useSession must be used inside a SessionProvider");
  }
  return session;
}

export function useOptionalSession(): AppSession | null {
  return useContext(SessionContext);
}
