import { defineConfig } from "vitest/config";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import svelteConfig from "./svelte.config.js";

export default defineConfig({
  plugins: [svelte(svelteConfig)],
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.ts"]
  }
});
