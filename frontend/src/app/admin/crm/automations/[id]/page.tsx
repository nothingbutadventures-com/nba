"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import { crm } from "@/lib/crm";
import type { WfAutomation, WfValidation } from "@/components/admin/crm/workflow/catalog";

function EditorSkeleton() {
  return (
    <Box sx={{ height: "calc(100vh - 56px - 44px)", display: "flex", flexDirection: "column", bgcolor: "#f8fafc" }}>
      <Box sx={{ height: 52, bgcolor: "#fff", borderBottom: "1px solid #e2e8f0", display: "flex", alignItems: "center", gap: 2, px: 2 }}>
        <Skeleton variant="circular" width={28} height={28} />
        <Skeleton variant="text" width={220} height={28} />
        <Box sx={{ flex: 1 }} />
        <Skeleton variant="rounded" width={90} height={30} />
        <Skeleton variant="rounded" width={90} height={30} />
      </Box>
      <Box sx={{ flex: 1, display: "flex" }}>
        <Box sx={{ width: 264, bgcolor: "#fff", borderRight: "1px solid #e2e8f0", p: 1.5, display: { xs: "none", md: "block" } }}>
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} variant="rounded" height={46} sx={{ mb: 1 }} />
          ))}
        </Box>
        <Box sx={{ flex: 1 }} />
        <Box sx={{ width: 340, bgcolor: "#fff", borderLeft: "1px solid #e2e8f0", p: 2, display: { xs: "none", md: "block" } }}>
          <Skeleton variant="text" width={140} />
          <Skeleton variant="rounded" height={36} sx={{ mt: 1 }} />
          <Skeleton variant="rounded" height={80} sx={{ mt: 1.5 }} />
        </Box>
      </Box>
    </Box>
  );
}

// The canvas is heavy (React Flow) — load it only when this route is opened
const WorkflowEditor = dynamic(() => import("@/components/admin/crm/workflow/WorkflowEditor"), { ssr: false, loading: () => <EditorSkeleton /> });

export default function WorkflowEditorPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const isNew = id === "new";
  const [data, setData] = useState<{ automation: WfAutomation; validation: WfValidation } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isNew || !id) return;
    let alive = true;
    setData(null);
    setError("");
    crm
      .get(`/automations/${id}`)
      .then((r) => alive && setData({ automation: r.data.automation, validation: r.data.validation }))
      .catch((e) => alive && setError(e.message || "Couldn't load this workflow"));
    return () => {
      alive = false;
    };
  }, [id, isNew]);

  if (error) {
    return (
      <Box sx={{ p: 6, textAlign: "center" }}>
        <Typography sx={{ fontWeight: 700, mb: 0.5 }}>Couldn&apos;t open this workflow</Typography>
        <Typography variant="body2" sx={{ color: "#64748b", mb: 2 }}>
          {error}
        </Typography>
        <Button component={Link} href="/admin/crm/automations" variant="outlined">
          Back to workflows
        </Button>
      </Box>
    );
  }
  if (isNew) return <WorkflowEditor key="new" initial={null} />;
  if (!data) return <EditorSkeleton />;
  return <WorkflowEditor key={data.automation._id} initial={data.automation} validation={data.validation} />;
}
