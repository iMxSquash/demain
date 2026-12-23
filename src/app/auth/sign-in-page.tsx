import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { SURFACE_CARD_CLASS } from "../../components/card-class";
import { Logo } from "../../components/logo";

/**
 * The frame of the pages outside the shell: sign in, second factor and setup (DESIGN.md section 25,
 * "System pages"). The logo, then one card of 400 px, in the middle of the screen. The compact rules
 * are media queries: signed out, there is no `frame` container to query.
 */
export async function SignInPage({
  title,
  intro,
  children,
}: {
  title: string;
  /** What to do, above the form. */
  intro?: string;
  children?: ReactNode;
}) {
  const t = await getTranslations("common");

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 py-8">
      <div className="[&>svg]:block [&>svg]:h-(--logo-height) [&>svg]:w-auto">
        <Logo label={t("appName")} />
      </div>
      <div className={`flex w-full max-w-100 flex-col gap-5 min-[761px]:p-8 ${SURFACE_CARD_CLASS}`}>
        <h1 className="text-title">{title}</h1>
        {intro === undefined ? null : <p className="text-text-muted">{intro}</p>}
        {children}
      </div>
    </main>
  );
}
