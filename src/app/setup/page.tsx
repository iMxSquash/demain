import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { hasOwner, MIN_PASSWORD_LENGTH } from "../../auth/owner";
import { parseEnv } from "../../storage/env";
import { withDatabase } from "../../storage/with-database";
import { AuthForm } from "../auth/auth-form";
import { SignInPage } from "../auth/sign-in-page";
import { setupAction } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.setup");
  return { title: t("metaTitle") };
}

export default async function SetupPage() {
  // The page reads the database, which does not exist at build time.
  await connection();
  if (withDatabase(hasOwner)) {
    redirect("/login");
  }
  const t = await getTranslations("auth.setup");
  const isTokenConfigured = parseEnv(process.env).DEMAIN_SETUP_TOKEN !== undefined;

  return (
    <SignInPage
      title={t("title")}
      intro={isTokenConfigured ? t("intro", { min: MIN_PASSWORD_LENGTH }) : t("unavailable")}
    >
      {isTokenConfigured ? (
        <AuthForm
          action={setupAction}
          fields={[
            { name: "token", label: t("token"), type: "masked", autoComplete: "off" },
            {
              name: "password",
              label: t("password"),
              type: "password",
              autoComplete: "new-password",
            },
            {
              name: "confirm",
              label: t("confirm"),
              type: "password",
              autoComplete: "new-password",
            },
          ]}
          submitLabel={t("submit")}
          fullWidthSubmit
        />
      ) : null}
    </SignInPage>
  );
}
