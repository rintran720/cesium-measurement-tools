/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CESIUM_ION_TOKEN: string;
  readonly VITE_ITWIN_SHARE_KEY: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
