"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type MenuItem = { href: string; label: string };

/** Menú principal: en el celular se desliza de costado. */
export function Menu({ items }: { items: MenuItem[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Principal" className="-mx-1 flex min-w-0 gap-1 overflow-x-auto [scrollbar-width:none]">
      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-11 shrink-0 items-center border-b-[3px] px-3 font-semibold whitespace-nowrap no-underline ${
              active ? "border-aceite text-tinta" : "border-transparent text-tinta-suave hover:text-tinta"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
