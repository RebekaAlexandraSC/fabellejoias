"use client";

import { usePathname } from "next/navigation";
import { Sidebar } from "@/components/layout/sidebar";

export function AppShell({ children }) {
  const pathname = usePathname();
  if (pathname.startsWith("/login") || /^\/catalogo\//.test(pathname)) return children;

  return (
    <div className="app-shell min-h-dvh bg-[#f8f8f7] xl:flex">
      <Sidebar />
      <main className="app-main min-w-0 flex-1 px-4 py-5 sm:px-6 xl:px-8 xl:py-8">
        {children}
      </main>
    </div>
  );
}
