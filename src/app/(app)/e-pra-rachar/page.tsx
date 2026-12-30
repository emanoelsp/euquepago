import { RachaView } from "@/components/groups/RachaView";

/** `?grupo=<id>` abre direto aquele grupo. */
export default async function EPraRacharPage({ searchParams }: { searchParams: Promise<{ grupo?: string | string[] }> }) {
  const { grupo } = await searchParams;
  return <RachaView groupId={typeof grupo === "string" ? grupo : undefined} />;
}
