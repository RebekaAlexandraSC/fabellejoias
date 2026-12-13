import { FinanceManager } from '@/components/finance/finance-manager';
import { createClient } from '@/lib/supabase/server';
import { obterResumoGestao } from '@/lib/management-summary';
import { dataVendaHoje } from '@/lib/sale-dates';
import { obterVencimentosMes } from '@/lib/finance-due-summary';
export default async function FinancePage({ searchParams }) {
 const supabase=await createClient();
 const hoje=dataVendaHoje();
 const parametros=await searchParams;
 const mes=/^\d{4}-(0[1-9]|1[0-2])$/.test(parametros?.mes || "") ? parametros.mes : hoje.slice(0,7);
 const [resumo,vencimentos]=await Promise.all([
  obterResumoGestao(supabase,mes,"financeiro"),
  obterVencimentosMes(supabase,hoje,mes),
 ]);
 return <FinanceManager mes={mes} indicadores={{...resumo,...vencimentos}} />;
}
