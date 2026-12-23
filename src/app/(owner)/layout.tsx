import { redirect } from "next/navigation";
import { logout } from "@/app/login/actions";
import NavBar from "@/app/_components/NavBar";
import { buildNavLinks } from "@/app/_components/navLinks";
import { getServerSession } from "@/lib/auth/getServerSession";
import { SessionProvider } from "@/lib/auth/SessionProvider";
import { OwnerCashBanner } from "./expenses/OwnerCashBanner";

export default async function OwnerLayout({ children }: LayoutProps<"/">) {
  const session = await getServerSession();
  if (!session) redirect("/login");
  if (session.role !== "owner") redirect("/pos");

  return (
    <SessionProvider session={session}>
      <div className="flex min-h-full flex-1 flex-col lg:flex-row">
        <NavBar
          links={buildNavLinks(true)}
          onLogout={logout}
          displayName={session.displayName}
          role="เจ้าของร้าน"
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <OwnerCashBanner />
          <div className="min-w-0 flex-1">{children}</div>
        </div>
      </div>
    </SessionProvider>
  );
}
