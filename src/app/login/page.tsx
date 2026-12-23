import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { hasOwner } from "../../auth/owner";
import { withDatabase } from "../../storage/with-database";
import { AuthForm } from "../auth/auth-form";
import { SignInPage } from "../auth/sign-in-page";
import { loginAction } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.login");
  return { title: t("metaTitle") };
}

export default async function LoginPage() {
  // The page reads the database, which does not exist at build time.
  await connection();
  if (!withDatabase(hasOwner)) {
    redirect("/setup");
  }
  const t = await getTranslations("auth.login");

  return (
    <SignInPage title={t("title")}>
      <AuthForm
        action={loginAction}
        fields={[
          {
            name: "password",
            label: t("password"),
            type: "password",
            autoComplete: "current-password",
          },
        ]}
        submitLabel={t("submit")}
        fullWidthSubmit
      />
    </SignInPage>
  );
}
