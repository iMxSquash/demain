import type { ComponentPropsWithRef, ReactNode } from "react";

// DESIGN.md section 28, "Planned matches": a 20 px native radio in a 44 px row, the ring of the
// checkbox. The dot is a border, not a fill, so it stays visible in forced colours.
const RING_CLASS =
  "mt-3 grid size-5 shrink-0 cursor-[inherit] appearance-none place-items-center rounded-full border-[1.5px] border-border-control bg-control " +
  "after:size-2 after:rounded-full after:border-4 after:border-on-primary after:opacity-0 checked:after:opacity-100 " +
  "pointer-fine:group-hover/radio:enabled:border-text checked:border-primary checked:bg-primary " +
  "disabled:border-border-glass disabled:bg-transparent disabled:after:border-text-muted";

type RadioProps = Omit<ComponentPropsWithRef<"input">, "type" | "className" | "children"> & {
  label: ReactNode;
};

export function Radio({ label, ...rest }: RadioProps) {
  return (
    <label className="group/radio flex min-h-11 max-w-[72ch] cursor-pointer items-start gap-3 has-disabled:cursor-not-allowed has-disabled:text-text-muted">
      <input {...rest} type="radio" className={RING_CLASS} />
      <span className="py-2.5">{label}</span>
    </label>
  );
}
