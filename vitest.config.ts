import { defineConfig } from "vitest/config";
export default defineConfig({
  // Vitest 4's default exclude omits dist/, so compiled *.test.js would be
  // collected as a second copy of the suite.
  test: {
    environment: "jsdom",
    globals: true,
    exclude: ["**/node_modules/**", "**/.git/**", "**/dist/**"],
  },
});
