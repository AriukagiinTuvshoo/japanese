import type { Plugin } from "vite";

/** DEV-only (`apply: "serve"`) golden set review middleware. */
export function contentReviewPlugin(root?: string): Plugin;
