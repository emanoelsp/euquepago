import { ReceiptCameraScanner } from "@/components/ReceiptCameraScanner";

/** `?grupo=<id>` abre a nota já no racha daquele grupo; `?grupo=novo`, em um grupo novo. */
export default async function ScannerPage({ searchParams }: { searchParams: Promise<{ grupo?: string | string[] }> }) {
  const { grupo } = await searchParams;
  const groupId = typeof grupo === "string" ? grupo : undefined;
  return (
    <div className="space-y-6">
      <div className="mx-auto max-w-xl">
        <h1 className="page-title">Ler nota fiscal</h1>
        <p className="mt-1 text-pretty text-muted">
          Fotografe a nota, confira o valor e a data, e escolha: fica nas suas contas ou é pra rachar com o grupo.
        </p>
      </div>
      <ReceiptCameraScanner key={groupId} initialGroupId={groupId} />
    </div>
  );
}
