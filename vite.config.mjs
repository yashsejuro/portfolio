import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { assemble, readingVersion } from "./scripts/assemble.mjs";

export default defineConfig({
  plugins: [
    react(),
    {
      name: "kibori-portfolio",
      configResolved() {
        assemble();
      },
      transformIndexHtml(html) {
        return html.replace("<!--reading-version-->", () => readingVersion());
      },
      configureServer(server) {
        server.watcher.on("change", (path) => {
          if (path.replaceAll("\\", "/").includes("/src/portfolio/")) {
            assemble();
            server.ws.send({ type: "full-reload" });
          }
        });
      },
      // The shared stylesheet also includes a font for unrelated ThreeUI components.
      enforce: "pre",
      transform(css, id) {
        if (id.endsWith("/shaders/threeui.css")) {
          return css.replace(/@font-face\s*\{[^}]*fragment-mono[^}]*\}/, "");
        }
      },
    },
  ],
});
