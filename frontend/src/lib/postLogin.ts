/** Where to send someone right after signing in: admins and anyone with a custom admin role → /admin
 *  (the admin layout then opens the first page their role allows); everyone else → their dashboard. */
export const landingPathFor = (user?: { role?: string; adminRole?: unknown } | null): string =>
  user && (user.role === "admin" || user.adminRole) ? "/admin" : "/dashboard";
