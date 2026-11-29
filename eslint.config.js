import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "legacy/**",
      "build/**",
      "node_modules/**",
      ".react-router/**",
      ".wrangler/**",
      "migrations/**",
      "worker-configuration.d.ts",
    ],
  },
  ...tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
);
