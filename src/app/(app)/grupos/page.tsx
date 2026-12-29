import { GroupsView } from "@/components/groups/GroupsView";

/** `?grupo=<id>` abre direto aquele grupo. */
export default async function GruposPage({ searchParams }: { searchParams: Promise<{ grupo?: string | string[] }> }) {
  const { grupo } = await searchParams;
  const groupId = typeof grupo === "string" ? grupo : undefined;
  return <GroupsView key={groupId} initialGroupId={groupId} />;
}
