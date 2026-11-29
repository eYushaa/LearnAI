import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const compat = new FlatCompat({ baseDirectory: __dirname });

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    files: ["lib/i18n/messages/*.ts"],
    rules: { "import/no-anonymous-default-export": "off" },
  },
  { ignores: [".next/**", "node_modules/**", "tests/**", "next-env.d.ts"] },
];

export default eslintConfig;
