import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type UserRole = "owner" | "staff";

export type AppSession = {
  userId: string;
  role: UserRole;
  displayName: string;
};

// Deduplicated per-request via React cache(): Server Layouts and Server Components
// can call getServerSession() freely while hitting Supabase Auth + profiles once.
export const getServerSession = cache(async (): Promise<AppSession | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, display_name")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || (profile.role !== "owner" && profile.role !== "staff")) {
    return null;
  }

  return {
    userId: user.id,
    role: profile.role,
    displayName: profile.display_name || (profile.role === "owner" ? "เจ้าของร้าน" : "พนักงาน"),
  };
});
