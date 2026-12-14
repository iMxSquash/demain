import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Suspense } from "react";

import { RealChart } from "./real-chart";
import { RealChartLoading } from "./real-chart-skeleton";

export default async function HomePage() {
  const t = await getTranslations("home");
  const links = [
    { href: "/accounts", label: t("accounts") },
    { href: "/transactions", label: t("transactions") },
    { href: "/balances", label: t("balances") },
    { href: "/imports", label: t("imports") },
    { href: "/categories", label: t("categories") },
    { href: "/rules", label: t("rules") },
    { href: "/synthesis", label: t("synthesis") },
    { href: "/planned", label: t("planned") },
    { href: "/currencies", label: t("currencies") },
    { href: "/backup", label: t("backup") },
  ];

  return (
    <main className="p-8">
      <h1 className="text-heading font-medium">Demain</h1>
      <nav aria-label={t("navLabel")} className="mt-4">
        <ul className="flex flex-wrap gap-6">
          {links.map((link) => (
            <li key={link.href}>
              <Link href={link.href} className="underline">
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <Suspense fallback={<RealChartLoading />}>
        <RealChart />
      </Suspense>
    </main>
  );
}
