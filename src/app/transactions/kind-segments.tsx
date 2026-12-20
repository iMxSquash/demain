import { ArrowDown, ArrowsLeftRight, ArrowUp, Percent } from "@phosphor-icons/react/ssr";

import { Icon } from "../../components/icon";

export const KIND_ICON = {
  expense: ArrowUp,
  income: ArrowDown,
  transfer: ArrowsLeftRight,
  interest: Percent,
} as const;
interface KindSegmentsProps<Kind extends keyof typeof KIND_ICON> {
  /** The name of the radios, posted with the form. */
  name: string;
  legend: string;
  options: readonly Kind[];
  value: Kind;
  onChange: (kind: Kind) => void;
  labelOf: (kind: Kind) => string;
}

/**
 * The type segments (Out, In, Move, Interest), native radios drawn as the neutral segmented control
 * of section 25: the chosen pill is `primary` and slides to its segment (DESIGN section 27).
 */
export function KindSegments<Kind extends keyof typeof KIND_ICON>({
  name,
  legend,
  options,
  value,
  onChange,
  labelOf,
}: KindSegmentsProps<Kind>) {
  return (
    <fieldset>
      <legend className="sr-only">{legend}</legend>
      {/* A utility class, not an inline style: the CSP forbids style attributes. Four segments are
          too narrow for an icon and a word in a row under 761 px: they stack, 52 px high. */}
      <div
        className={`segmented grid w-full [&_label]:gap-2 [&_label]:px-1 ${
          options.length === 4
            ? "[--n:4] max-[761px]:[&_label]:min-h-13 max-[761px]:[&_label]:flex-col max-[761px]:[&_label]:gap-0.5 max-[761px]:[&_label]:text-[0.75rem]/3.5"
            : "[--n:3]"
        }`}
      >
        {options.map((option) => (
          <label key={option}>
            <input
              type="radio"
              name={name}
              value={option}
              checked={option === value}
              onChange={() => onChange(option)}
            />
            <Icon icon={KIND_ICON[option]} />
            {labelOf(option)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
