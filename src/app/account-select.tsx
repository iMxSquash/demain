import type { ComponentProps } from "react";

import { Select } from "../components/select";

/** The list of accounts of a form, with nothing chosen at first. */
export function AccountSelect({
  accounts,
  placeholder,
  ...props
}: Omit<ComponentProps<typeof Select>, "children"> & {
  accounts: readonly { id: number; name: string }[];
  placeholder: string;
}) {
  return (
    <Select {...props}>
      <option value="">{placeholder}</option>
      {accounts.map(({ id, name }) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </Select>
  );
}
