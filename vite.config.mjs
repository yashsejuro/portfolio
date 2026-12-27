import { defineConfig } from "vite";

// The painting engine uses ordered classic scripts and same-origin WebGL textures.
export default defineConfig({
  base: "./",
  publicDir: "painting",
});
