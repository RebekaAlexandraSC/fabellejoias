import { listarTodos } from "./listar-todos";
import { dataVendaHoje } from "./sale-dates";
import { intervaloMes } from "./management-summary";

export async function obterVencimentosMes(supabase, hoje = dataVendaHoje()) {
  const { fim } = intervaloMes(hoje.slice(0, 7));
  const resultados = await Promise.all(["parcelas", "parcelas_saidas"].map(tabela =>
    listarTodos(() => supabase.from(tabela).select("valor").is("data_pagamento", null)
      .gte("data_vencimento", hoje).lte("data_vencimento", fim).order("id"))
  ));
  if (resultados.some(result => result.error)) throw new Error("Não foi possível carregar os vencimentos do mês.");
  const [receber, pagar] = resultados.map(result => result.data);
  const somar = registros => registros.reduce((total, registro) => total + Math.round(Number(registro.valor) * 100), 0) / 100;
  return { receivableDueThisMonth: somar(receber), receivableDueCount: receber.length,
    payableDueThisMonth: somar(pagar), payableDueCount: pagar.length };
}
