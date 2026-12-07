import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";
import Grid from "@mui/material/Grid";

/** Route-level skeleton shown while a CRM screen's code loads, so navigation feels instant */
export default function CrmLoading() {
  return (
    <Box sx={{ p: { xs: 2, sm: 3 }, bgcolor: "#f8fafc", minHeight: "100%" }}>
      <Skeleton variant="text" width={180} height={32} />
      <Skeleton variant="text" width={280} height={20} sx={{ mb: 2.5 }} />
      <Grid container spacing={2} sx={{ mb: 2 }}>
        {Array.from({ length: 4 }).map((_, i) => (
          <Grid key={i} size={{ xs: 6, md: 3 }}>
            <Skeleton variant="rounded" height={96} />
          </Grid>
        ))}
      </Grid>
      <Skeleton variant="rounded" height={320} />
    </Box>
  );
}
