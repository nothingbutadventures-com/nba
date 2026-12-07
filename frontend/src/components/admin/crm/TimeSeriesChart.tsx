"use client";

import React, { useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";

export interface SeriesPoint {
  date: string;
  [k: string]: number | string;
}

interface Props {
  data: SeriesPoint[];
  series: { key: string; label: string; color: string }[];
  height?: number;
}

/** Minimal dependency-free line/area chart with hover tooltip */
export default function TimeSeriesChart({ data, series, height = 220 }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 800;
  const H = height;
  const pad = { l: 34, r: 8, t: 10, b: 22 };

  const { max, x, y } = useMemo(() => {
    const m = Math.max(1, ...data.flatMap((d) => series.map((s) => Number(d[s.key]) || 0)));
    const nice = m <= 5 ? 5 : Math.ceil(m / 5) * 5;
    return {
      max: nice,
      x: (i: number) => pad.l + (data.length <= 1 ? 0 : (i / (data.length - 1)) * (W - pad.l - pad.r)),
      y: (v: number) => pad.t + (1 - v / nice) * (H - pad.t - pad.b),
    };
  }, [data, series, H]);

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(max * t));
  const labelEvery = Math.max(1, Math.ceil(data.length / 7));

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const idx = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (data.length - 1));
    setHover(Math.max(0, Math.min(data.length - 1, idx)));
  };

  return (
    <Box sx={{ position: "relative" }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} onMouseMove={onMove} onMouseLeave={() => setHover(null)} style={{ display: "block" }}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#eef2f6" />
            <text x={pad.l - 6} y={y(t) + 3} textAnchor="end" fontSize="10" fill="#94a3b8">
              {t}
            </text>
          </g>
        ))}
        {series.map((s, si) => {
          const pts = data.map((d, i) => `${x(i)},${y(Number(d[s.key]) || 0)}`);
          const area = `M${x(0)},${y(0)} L${pts.join(" L")} L${x(data.length - 1)},${y(0)} Z`;
          return (
            <g key={s.key}>
              {si === 0 && <path d={area} fill={s.color} opacity={0.08} />}
              <polyline points={pts.join(" ")} fill="none" stroke={s.color} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
            </g>
          );
        })}
        {data.map((d, i) =>
          i % labelEvery === 0 ? (
            <text key={d.date} x={x(i)} y={H - 6} textAnchor="middle" fontSize="10" fill="#94a3b8">
              {new Date(d.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
            </text>
          ) : null,
        )}
        {hover !== null && data[hover] && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="#cbd5e1" strokeDasharray="3 3" />
            {series.map((s) => (
              <circle key={s.key} cx={x(hover)} cy={y(Number(data[hover][s.key]) || 0)} r={3.5} fill="#fff" stroke={s.color} strokeWidth={2} />
            ))}
          </g>
        )}
      </svg>
      {hover !== null && data[hover] && (
        <Box sx={{ position: "absolute", top: 4, left: `${Math.min(Math.max((x(hover) / W) * 100, 12), 82)}%`, transform: "translateX(-50%)", bgcolor: "#0f172a", color: "#fff", borderRadius: "6px", px: 1.25, py: 0.75, pointerEvents: "none", fontSize: "0.72rem", whiteSpace: "nowrap" }}>
          <Typography sx={{ fontSize: "0.7rem", color: "#94a3b8", mb: 0.25 }}>{new Date(data[hover].date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</Typography>
          {series.map((s) => (
            <Box key={s.key} sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
              <Box sx={{ width: 7, height: 7, borderRadius: "50%", bgcolor: s.color }} />
              {s.label}: <b>{Number(data[hover][s.key]) || 0}</b>
            </Box>
          ))}
        </Box>
      )}
      <Box sx={{ display: "flex", gap: 2, mt: 0.5, pl: 4 }}>
        {series.map((s) => (
          <Box key={s.key} sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
            <Box sx={{ width: 8, height: 8, borderRadius: "2px", bgcolor: s.color }} />
            <Typography variant="caption">{s.label}</Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
