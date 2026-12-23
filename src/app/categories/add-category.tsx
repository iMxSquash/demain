import { useTranslations } from "next-intl";

import { DEFAULT_CATEGORY_COLOR, DEFAULT_CATEGORY_ICON } from "../../domain/category";
import { AddDialog, type AddDialogVariant } from "../add-dialog";
import { createCategoryAction } from "./actions";
import { CategoryForm } from "./category-form";

/** "Add a category" and its dialog. The form needs no data. */
export function AddCategory({ variant }: { variant?: AddDialogVariant }) {
  const t = useTranslations("categories");

  return (
    <AddDialog label={t("addHeading")} variant={variant}>
      <CategoryForm
        action={createCategoryAction}
        initialName=""
        initialIcon={DEFAULT_CATEGORY_ICON}
        initialColor={DEFAULT_CATEGORY_COLOR}
        submitLabel={t("addSubmit")}
      />
    </AddDialog>
  );
}
