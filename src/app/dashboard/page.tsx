import { redirect } from "next/navigation";

export default async function DashboardRedirect({
  searchParams,
}: {
  searchParams: Promise<{ tour?: string }>;
}) {
  const { tour } = await searchParams;
  redirect(tour ? `/?tour=${encodeURIComponent(tour)}` : "/");
}
