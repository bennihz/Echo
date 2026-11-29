import { cookies } from "next/headers";

/**
 * Hosted demo (Vercel) only. Locally neither variable is set, so nothing here changes behaviour:
 * HOSTED_DEMO shows the "fictional data" badge, DEMO_ADMIN_TOKEN gates the admin surfaces
 * (/demo, /api/demo/*, /settings, /api/indicators*) in middleware.ts.
 */
export const ADMIN_COOKIE = "echo_admin";
export const isHostedDemo = () => process.env.HOSTED_DEMO === "true";

/** True locally (no token configured) and for a device that opened /demo?token=… once. */
export async function isAdmin(): Promise<boolean> {
  const token = process.env.DEMO_ADMIN_TOKEN;
  if (!token) return true;
  return (await cookies()).get(ADMIN_COOKIE)?.value === token;
}
