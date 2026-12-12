import { listarTodos } from './listar-todos';
import { dataVendaHoje } from './sale-dates';
export function intervaloMes(mes) {
 const [ano,numero]=mes.split('-').map(Number);
 if(!/^\d{4}-\d{2}$/.test(mes)||numero<1||numero>12)throw new Error('Mês inválido.');
 return {inicio:mes+'-01',fim:new Date(Date.UTC(ano,numero,0)).toISOString().slice(0,10)};
}
export async function obterResumoGestao(supabase,mes,escopo="geral") {
 const {inicio,fim}=intervaloMes(mes);
 const {data,error}=await supabase.rpc(escopo==='financeiro'?'consultar_resumo_financeiro':escopo==='relatorios'?'consultar_resumo_relatorios':'consultar_resumo_gestao',{p_inicio:inicio,p_fim:fim});
 if(!error)return data;
 if(!['PGRST202','42883'].includes(error.code))throw new Error('Não foi possível carregar os indicadores.');
 const consultas=[['vendas','id,valor_total,data_venda,clientes(nome)','data_venda'],['saidas','valor_total,data_saida','data_saida'],['parcelas','id,valor,data_pagamento,data_vencimento,vendas(cliente_id)',null],['parcelas_saidas','valor,data_pagamento,data_vencimento',null],['produtos','quantidade_estoque,estoque_minimo,ativo',null],['entradas_estoque','quantidade_disponivel,custo_unitario',null]];
 const resultados=await Promise.all(consultas.map(([t,s,d])=>listarTodos(()=>{let q=supabase.from(t).select(s).order('id');if(d)q=q.gte(d,inicio).lte(d,fim);return q;})));
 if(resultados.some(r=>r.error))throw new Error('Não foi possível carregar todos os indicadores.');
 const [vendas,saidas,receber,pagar,produtos,lotes]=resultados.map(r=>r.data);
 const pendentes=r=>r.filter(i=>i.data_pagamento==null),mesPago=r=>r.filter(i=>i.data_pagamento>=inicio&&i.data_pagamento<=fim),soma=(r,c)=>r.reduce((a,b)=>a+Math.round(Number(b[c]||0)*100),0)/100;
 const hoje=dataVendaHoje(),ativos=produtos.filter(p=>p.ativo);
 return {salesThisMonth:soma(vendas,'valor_total'),salesCount:vendas.length,expenses:soma(saidas,'valor_total'),receivable:soma(pendentes(receber),'valor'),receivableCount:pendentes(receber).length,receivableClients:new Set(pendentes(receber).map(p=>p.vendas?.cliente_id)).size,payable:soma(pendentes(pagar),'valor'),payableCount:pendentes(pagar).length,received:soma(mesPago(receber),'valor'),receivedCount:mesPago(receber).length,paid:soma(mesPago(pagar),'valor'),paidCount:mesPago(pagar).length,stockQuantity:ativos.reduce((s,p)=>s+Number(p.quantidade_estoque),0),lowStockCount:ativos.filter(p=>p.quantidade_estoque<=p.estoque_minimo).length,stockValue:lotes.reduce((s,l)=>s+Number(l.quantidade_disponivel)*Number(l.custo_unitario),0),overdueCount:[...pendentes(receber),...pendentes(pagar)].filter(p=>p.data_vencimento<hoje).length,recentSales:vendas.sort((a,b)=>b.data_venda.localeCompare(a.data_venda)||a.id.localeCompare(b.id)).slice(0,5)};
}
