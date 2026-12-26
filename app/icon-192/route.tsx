import { ImageResponse } from "next/og";

export const runtime = "edge";

export async function GET() {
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
          borderRadius: 42,
        }}
      >
        <div style={{ display: "flex", gap: 10, marginBottom: 10 }}>
          <div style={{ width: 26, height: 26, borderRadius: 8, background: "#F97316" }} />
          <div style={{ width: 26, height: 26, borderRadius: 8, background: "#10B981" }} />
          <div style={{ width: 26, height: 26, borderRadius: 8, background: "#3B82F6" }} />
        </div>
        <div style={{ fontSize: 24, fontWeight: 800, color: "#ffffff", letterSpacing: -1 }}>
          AI OS
        </div>
      </div>
    ),
    { width: 192, height: 192 }
  );
}
