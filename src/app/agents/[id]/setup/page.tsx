import { redirect } from "next/navigation";

export default async function AgentSetupRedirect({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/agents/${id}/configure`);
}
