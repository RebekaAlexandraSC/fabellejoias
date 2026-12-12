import { FinanceManager } from '@/components/finance/finance-manager';
import { createClient } from '@/lib/supabase/server';
import { obterResumoGestao } from '@/lib/management-summary';
import { dataVendaHoje } from '@/lib/sale-dates';
export default async function FinancePage() {
 const supabase=await createClient();
 return <FinanceManager indicadores={await obterResumoGestao(supabase,dataVendaHoje().slice(0,7),"financeiro")} />;
}
