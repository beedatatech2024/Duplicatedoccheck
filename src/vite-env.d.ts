interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_ANON_KEY: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module "*.css";

declare module "tesseract.js/dist/tesseract.esm.min.js" {
  const Tesseract: {
    recognize: (...args: unknown[]) => Promise<unknown>;
  };
  export default Tesseract;
}
