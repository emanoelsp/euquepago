import { AppShell } from "@/components/AppShell";
import { FinanceProvider } from "@/context/FinanceContext";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <FinanceProvider>
      <AppShell>{children}</AppShell>
    </FinanceProvider>
  );
}
