import { ImageResponse } from "next/og";

export const size = {
  width: 512,
  height: 512,
};

export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(145deg, #090d18 0%, #06070b 100%)",
          borderRadius: 110,
          border: "10px solid rgba(255,255,255,0.08)",
        }}
      >
        <div
          style={{
            display: "flex",
            gap: 26,
            marginBottom: 28,
          }}
        >
          <div
            style={{
              width: 68,
              height: 68,
              borderRadius: 22,
              background: "#F97316",
              boxShadow: "0 0 36px rgba(249,115,22,0.55)",
            }}
          />
          <div
            style={{
              width: 68,
              height: 68,
              borderRadius: 22,
              background: "#10B981",
              boxShadow: "0 0 36px rgba(16,185,129,0.55)",
            }}
          />
          <div
            style={{
              width: 68,
              height: 68,
              borderRadius: 22,
              background: "#3B82F6",
              boxShadow: "0 0 36px rgba(59,130,246,0.55)",
            }}
          />
        </div>
        <div
          style={{
            fontSize: 64,
            fontWeight: 800,
            color: "#ffffff",
            letterSpacing: -2,
          }}
        >
          AI OS
        </div>
      </div>
    ),
    { ...size }
  );
}
