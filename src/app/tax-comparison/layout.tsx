import Link from "next/link";
import NavBar from "@/components/NavBar";
import { getCurrentUserProfile } from "@/lib/auth";

// Public page: approved users keep the usual navigation, everyone else gets a plain header.
export default async function TaxComparisonLayout({ children }: { children: React.ReactNode }) {
  const profile = await getCurrentUserProfile();

  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      {profile?.enabled ? (
        <NavBar />
      ) : (
        <header className="border-b border-gray-200 bg-white">
          <div className="h-1 bg-red-700" />
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
            <span className="flex items-center gap-2 text-sm font-semibold text-gray-900">
              <span className="h-2.5 w-2.5 rounded-full bg-red-700" />
              JP ImportTools
            </span>
            <Link href="/login" className="text-sm text-gray-500 hover:text-red-700">
              Sign in
            </Link>
          </div>
        </header>
      )}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
    </div>
  );
}
