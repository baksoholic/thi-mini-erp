import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import type { CashAccount } from "@/lib/types";
import { SimpleSelect } from "@/components/kit";

export function useCashAccounts() {
  return useQuery({ queryKey: ["cash-accounts"], queryFn: () => apiGet<CashAccount[]>("/cash-accounts") });
}

export function AccountSelect({ value, onChange, testid, className }: { value: string; onChange: (v: string) => void; testid: string; className?: string }) {
  const { data = [] } = useCashAccounts();
  return <SimpleSelect testid={testid} className={className} value={value} onChange={onChange} options={data.filter((a) => a.aktif).map((a) => [a.kode, `${a.nama} (${a.kode})`])} />;
}
