import { createRoot } from "react-dom/client";
import { KiboriLandingPage } from "./shaders/kibori-landing-page/KiboriLandingPage";
import "./shaders/threeui.css";

export function Scene() {
  return (
    <div className="shader-frame">
      <KiboriLandingPage />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<Scene />);
