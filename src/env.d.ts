/** Set by vite.config.ts: the short commit id in CI, "dev" otherwise. */
declare const __BUILD_ID__: string;
/** Optional build setting: comma-separated https origins a result may be sent back to (ADR 0014). */
interface ImportMetaEnv {
  readonly VITE_RETURN_ORIGINS?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
