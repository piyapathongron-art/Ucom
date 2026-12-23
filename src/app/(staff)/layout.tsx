import { redirect } from "next/navigation";
import { logout } from "@/app/login/actions";
import NavBar from "@/app/_components/NavBar";
import { buildNavLinks } from "@/app/_components/navLinks";
import { getServerSession } from "@/lib/auth/getServerSession";
import { SessionProvider } from "@/lib/auth/SessionProvider";
import { GlobalPendingCash } from "./pos/GlobalPendingCash";

export default async function StaffLayout({ children }: LayoutProps<"/">) {
  const session = await getServerSession();
  if (!session) redirect("/login");
  const isOwner = session.role === "owner";

  return (
    <SessionProvider session={session}>
      <div className="flex min-h-full flex-1 flex-col lg:flex-row">
        <NavBar
          links={buildNavLinks(isOwner)}
          onLogout={logout}
          displayName={session.displayName}
          role={isOwner ? "เจ้าของร้าน" : "พนักงาน"}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <GlobalPendingCash />
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
        </div>
      </div>
    </SessionProvider>
  );
}
