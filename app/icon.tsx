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
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(145deg, #0d1424 0%, #060911 100%)",
          borderRadius: 112,
          border: "8px solid rgba(148,163,184,0.18)",
        }}
      >
        <svg
          width="390"
          height="390"
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M32 4.5L55.5 18.1V45.9L32 59.5L8.5 45.9V18.1L32 4.5Z"
            fill="#0B101D"
            stroke="#38BDF8"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <circle cx="32" cy="32" r="17" stroke="#94A3B8" strokeOpacity="0.28" strokeWidth="1.4" strokeDasharray="4 4" />
          <path d="M32 32L17.3 23.5" stroke="#F97316" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M32 32L46.7 23.5" stroke="#3B82F6" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M32 32L32 49" stroke="#10B981" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="17.3" cy="23.5" r="5.5" fill="#F97316" stroke="#0B101D" strokeWidth="1.8" />
          <circle cx="46.7" cy="23.5" r="5.5" fill="#3B82F6" stroke="#0B101D" strokeWidth="1.8" />
          <circle cx="32" cy="49" r="5.5" fill="#10B981" stroke="#0B101D" strokeWidth="1.8" />
          <circle cx="32" cy="32" r="8.6" fill="#0F172A" stroke="#CBD5E1" strokeWidth="2" />
          <circle cx="32" cy="32" r="4.6" fill="#E0F2FE" />
        </svg>
      </div>
    ),
    { ...size }
  );
}
