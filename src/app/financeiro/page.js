import { FinanceManager } from '@/components/finance/finance-manager';
import { createClient } from '@/lib/supabase/server';
import { obterResumoGestao } from '@/lib/management-summary';
import { dataVendaHoje } from '@/lib/sale-dates';
import { obterVencimentosMes } from '@/lib/finance-due-summary';
export default async function FinancePage() {
 const supabase=await createClient();
 const hoje=dataVendaHoje();
 const [resumo,vencimentos]=await Promise.all([
  obterResumoGestao(supabase,hoje.slice(0,7),"financeiro"),
  obterVencimentosMes(supabase,hoje),
 ]);
 return <FinanceManager indicadores={{...resumo,...vencimentos}} />;
}
