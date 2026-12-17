import overview from "../dashboard/dashboard.module.css";
import home from "./home.module.css";

export type HomeVariant = "home" | "overview";

/**
 * Home and Overview share their blocks and differ by size only: each page defines the same sized
 * classes in its own stylesheet. The classes without a size of their own stay in `home.module.css`.
 */
export const VARIANT_STYLES: Record<HomeVariant, Record<string, string>> = { home, overview };
