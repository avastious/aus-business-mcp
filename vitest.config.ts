import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
    // Tests must never reach the real ABR. client.test.ts / server.test.ts inject a mock fetch.
    unstubGlobals: true,
  },
});
