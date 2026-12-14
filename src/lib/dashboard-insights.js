import { listarTodos } from "./listar-todos";
import { intervaloMes } from "./management-summary";

export function periodosPainel(mes) {
  const { inicio, fim } = intervaloMes(mes);
  const [ano, numero] = mes.split("-").map(Number);
  const meses = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(ano, numero - 6 + i, 1)).toISOString().slice(0, 7));
  return { inicio, fim, meses, inicioHistorico: meses[0] + "-01" };
}

export function montarAnalisesPainel(mes, { vendas = [], despesas = [], recebimentos = [], pagamentos = [], produtos = [] }) {
  const { inicio, fim, meses } = periodosPainel(mes);
  const centavos = valor => Math.round(Number(valor || 0) * 100);
  const historico = meses.map(periodo => ({ mes: periodo, vendas: 0, despesas: 0 }));
  const dias = Array.from({ length: Number(fim.slice(-2)) }, (_, i) => ({ data: `${mes}-${String(i + 1).padStart(2, "0")}`, recebido: 0, pago: 0 }));
  const categorias = new Map();
  for (const venda of vendas) {
    const ponto = historico.find(item => item.mes === venda.data_venda.slice(0, 7));
    if (ponto) ponto.vendas += centavos(venda.valor_total);
  }
  for (const despesa of despesas) {
    const ponto = historico.find(item => item.mes === despesa.data_saida.slice(0, 7));
    if (ponto) ponto.despesas += centavos(despesa.valor_total);
    if (despesa.data_saida >= inicio && despesa.data_saida <= fim) categorias.set(despesa.categoria, (categorias.get(despesa.categoria) || 0) + centavos(despesa.valor_total));
  }
  for (const [registros, campo] of [[recebimentos, "recebido"], [pagamentos, "pago"]]) {
    for (const registro of registros) {
      const ponto = dias.find(item => item.data === registro.data_pagamento);
      if (ponto) ponto[campo] += centavos(registro.valor);
    }
  }
  let estimado = 0, custo = 0, quantidade = 0, semPreco = 0;
  for (const produto of produtos) {
    const unidades = Number(produto.quantidade_estoque);
    const lotes = produto.entradas_estoque || [];
    const precos = lotes.filter(lote => lote.preco_sugerido != null).map(lote => centavos(lote.preco_sugerido));
    quantidade += unidades;
    if (precos.length) estimado += unidades * Math.max(...precos);
    else semPreco += unidades;
    custo += lotes.reduce((total, lote) => total + Number(lote.quantidade_disponivel || 0) * centavos(lote.custo_unitario), 0);
  }
  return {
    historico: historico.map(item => ({ ...item, vendas: item.vendas / 100, despesas: item.despesas / 100 })),
    dias: dias.map(item => ({ ...item, recebido: item.recebido / 100, pago: item.pago / 100 })),
    categorias: [...categorias].map(([categoria, valor]) => ({ categoria, valor: valor / 100 })).sort((a, b) => b.valor - a.valor || a.categoria.localeCompare(b.categoria)),
    estoque: { estimado: estimado / 100, custo: custo / 100, quantidade, semPreco, referencias: produtos.length },
  };
}

export async function obterAnalisesPainel(supabase, mes) {
  const { inicio, fim, inicioHistorico } = periodosPainel(mes);
  const { data, error } = await supabase.rpc("consultar_analises_painel", { p_mes: inicio });
  if (!error) return data;
  if (!["PGRST202", "42883"].includes(error.code)) throw new Error("Não foi possível carregar as análises da loja.");
  // Compatibility until the aggregate RPC is installed. Only the required period and fields are read.
  const consultas = [
    () => supabase.from("vendas").select("valor_total,data_venda").gte("data_venda", inicioHistorico).lte("data_venda", fim).order("id"),
    () => supabase.from("saidas").select("valor_total,data_saida,categoria").gte("data_saida", inicioHistorico).lte("data_saida", fim).order("id"),
    () => supabase.from("parcelas").select("valor,data_pagamento").gte("data_pagamento", inicio).lte("data_pagamento", fim).order("id"),
    () => supabase.from("parcelas_saidas").select("valor,data_pagamento").gte("data_pagamento", inicio).lte("data_pagamento", fim).order("id"),
    () => supabase.from("produtos").select("quantidade_estoque,entradas_estoque(preco_sugerido,quantidade_disponivel,custo_unitario)").eq("ativo", true).gt("quantidade_estoque", 0).order("id"),
  ];
  const resultados = await Promise.all(consultas.map(consulta => listarTodos(consulta)));
  if (resultados.some(result => result.error)) throw new Error("Não foi possível carregar todas as análises da loja.");
  const [vendas, despesas, recebimentos, pagamentos, produtos] = resultados.map(result => result.data);
  return montarAnalisesPainel(mes, { vendas, despesas, recebimentos, pagamentos, produtos });
}
