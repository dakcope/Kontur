import ts from "typescript-eslint";
export default [
  {
    files: ["src/**/*.ts*"],
    languageOptions: { parser: ts.parser },
    rules: { "no-debugger": "error", "no-unreachable": "error" },
  },
];
