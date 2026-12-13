import { defineConfig } from "vitest/config";

export default defineConfig({
  define: {
    // Expo provides this compile-time global in app builds; Vitest's Node runtime does not.
    __DEV__: "true",
  },
});
