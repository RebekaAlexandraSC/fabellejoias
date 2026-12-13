"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { createClient } from "@/lib/supabase/client";

const primaryNav = [
  ["Visão geral", "grid", true, "/"],
  ["Clientes", "users", false, "/clientes"],
  ["Produtos", "gem", false, "/produtos"],
  ["Estoque", "box", false, "/estoque"],
  ["Vendas", "shoppingBag", false, "/vendas"],
  ["Lançamento de notas", "receipt", false, "/saidas"],
  ["Financeiro", "wallet", false, "/financeiro"],
  ["Relatórios", "chart", false, "/relatorios"],
];

export function Sidebar() {
  const pathname = usePathname();
  const [email, setEmail] = useState("");
  const [menuAberto, setMenuAberto] = useState(false);
  useEffect(() => {
    createClient()
      .auth.getUser()
      .then(({ data }) => setEmail(data.user?.email || ""));
  }, []);
  useEffect(() => { setMenuAberto(false); }, [pathname]);
  useEffect(() => {
    const fechar = (event) => { if (event.key === "Escape") setMenuAberto(false); };
    const media = window.matchMedia("(min-width: 1280px)");
    const redimensionar = () => { if(media.matches) setMenuAberto(false); };
    window.addEventListener("keydown", fechar); media.addEventListener("change",redimensionar);
    return () => {window.removeEventListener("keydown",fechar);media.removeEventListener("change",redimensionar);};
  }, []);
  return (
    <aside className="app-sidebar sticky top-0 z-40 border-b border-[#ebe8e5] bg-white xl:flex xl:h-dvh xl:w-60 xl:shrink-0 xl:flex-col xl:overflow-y-auto xl:border-b-0 xl:border-r 2xl:w-64">
      <div className="flex h-16 shrink-0 items-center justify-between px-4 xl:h-auto xl:justify-center xl:px-5 xl:py-6">
        <Link href="/" className="flex h-11 w-40 items-center justify-center xl:h-16 xl:w-44">
            <img
              src="/logo-fabelle.png"
              alt="Logo Fabelle Joias"
              className="h-full w-full object-contain"
            />
        </Link>
        <button aria-label={menuAberto ? "Fechar menu" : "Abrir menu"} aria-expanded={menuAberto} aria-controls="mobile-menu" onClick={() => setMenuAberto(!menuAberto)} className="grid size-11 place-items-center rounded-lg p-2 text-[#786e69] hover:bg-[#faf6f4] xl:hidden">
          <Icon name={menuAberto ? "close" : "menu"} size={22} />
        </button>
      </div>
      <nav
        className="hidden px-3 pb-3 xl:block xl:px-3 xl:pb-0"
        aria-label="Navegação principal"
      >
        {primaryNav.map(([label, icon, active, href]) => (
          <NavItem
            key={label}
            label={label}
            icon={icon}
            active={href === "/" ? pathname === "/" : pathname.startsWith(href)}
            href={href}
          />
        ))}
      </nav>
      {menuAberto && <div id="mobile-menu" data-mobile-menu className="animate-modal-in absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain z-50 border-b border-[#ebe8e5] bg-white p-3 shadow-xl xl:hidden"><nav className="space-y-1">{primaryNav.map(([label, icon, active, href]) => <NavItem key={label} label={label} icon={icon} active={href === "/" ? pathname === "/" : pathname.startsWith(href)} href={href} onNavigate={() => setMenuAberto(false)} />)}</nav><div className="mt-3 border-t border-[#f0edeb] px-3 pt-4"><p className="truncate text-sm font-semibold text-[#8f625a]">{email || "Fabelle Joias"}</p><SignOutButton className="mt-2 text-sm" /></div></div>}
      <div className="mt-auto hidden border-t border-[#f0edeb] p-3 xl:block">
        <div className="mt-4 rounded-xl bg-[#faf6f4] p-3">
          <p className="truncate text-xs font-semibold text-[#8f625a]">
            {email || "Fabelle Joias"}
          </p>
          <p className="mt-1 text-xs leading-5 text-[#9a817b]">
            Conta conectada
          </p>
          <SignOutButton />
        </div>
      </div>
    </aside>
  );
}

function NavItem({ label, icon, active = false, href = "#", onNavigate }) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      className={`flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${active ? "bg-[#f8ece9] text-[#8e6058]" : "text-[#78716c] hover:bg-[#faf9f8] hover:text-[#4c4743]"}`}
    >
      <Icon name={icon} size={19} />
      <span>{label}</span>
    </Link>
  );
}
