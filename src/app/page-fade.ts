// Home and Overview show everything at once; every other page keeps the fade of DESIGN section 6
// (section 22, "Motion", owner answer 5 B).
const STILL_PATHS: readonly string[] = ["/", "/dashboard"];

export function hasPageFade(pathname: string): boolean {
  return !STILL_PATHS.includes(pathname);
}
