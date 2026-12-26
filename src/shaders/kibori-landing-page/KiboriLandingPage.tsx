import { useEffect, useRef, useState, type CSSProperties } from "react";

export type KiboriLandingPageProps = { className?: string; style?: CSSProperties };

export function KiboriLandingPage({ className = "", style }: KiboriLandingPageProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [hostVisible, setHostVisible] = useState(true);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      setHostVisible(entry?.isIntersecting ?? true);
    }, { rootMargin: "80px" });
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  // Preserve scroll and focus when a visitor switches tabs. The local document
  // suspends its animation frames while hidden.
  return (
    <div ref={hostRef}
      className={`threeui-background kibori-landing-page${className ? ` ${className}` : ""}`}
      role="group" aria-label="Yash Divate’s portfolio"
      data-state={!hostVisible ? "paused" : ready ? "ready" : "loading"}
      style={{ position: "relative", overflow: "hidden", background: "#0a0806", pointerEvents: "auto", ...style }}>
      {hostVisible && (
        <iframe title="Yash Divate — interactive portfolio" src="/landing-pages/kibori.html"
          sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
          loading="eager" onLoad={() => setReady(true)}
          style={{ position: "absolute", inset: 0, display: "block", width: "100%", height: "100%", border: 0,
            background: "#0a0806", opacity: ready ? 1 : 0, pointerEvents: ready ? "auto" : "none", transition: "opacity 240ms ease-out" }} />
      )}
    </div>
  );
}
