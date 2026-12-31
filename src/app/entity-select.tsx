import type { ComponentProps } from "react";

import { Select } from "../components/select";

/** The list of accounts or of categories of a form or a filter, with nothing chosen at first. */
export function EntitySelect({
  options,
  placeholder,
  ...props
}: Omit<ComponentProps<typeof Select>, "children"> & {
  options: readonly { id: number | string; name: string }[];
  placeholder: string;
}) {
  return (
    <Select {...props}>
      <option value="">{placeholder}</option>
      {options.map(({ id, name }) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </Select>
  );
}
