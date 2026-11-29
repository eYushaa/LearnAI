import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px",
          background: "#FAFAFA",
          color: "#171717",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div
            style={{
              width: "44px",
              height: "44px",
              borderRadius: "10px",
              background: "#4f46e5",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#ffffff",
              fontSize: "22px",
              fontWeight: 700,
            }}
          >
            L
          </div>
          <span style={{ fontSize: "28px", fontWeight: 600 }}>LinguaPath</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px", maxWidth: "880px" }}>
          <div style={{ fontSize: "58px", fontWeight: 700, lineHeight: 1.1, letterSpacing: "-0.03em" }}>
            AI-Powered Personalized Language Learning
          </div>
          <div style={{ fontSize: "26px", color: "#737373", lineHeight: 1.4 }}>
            Dynamic curriculum trees, adaptive lessons, context-aware translation, AI tutor, and spaced repetition.
          </div>
        </div>

        <div style={{ fontSize: "20px", color: "#4f46e5", fontWeight: 500 }}>linguapath.app</div>
      </div>
    ),
    size,
  );
}
