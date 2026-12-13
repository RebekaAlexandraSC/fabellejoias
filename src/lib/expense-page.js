// Read only the requested page; related installments supply the current payment status.
export async function consultarNotasPagina(supabase, opcoes, pagina, tamanho, signal) {
  const { busca = "", data_inicio = "", data_fim = "" } = opcoes;
  if (data_inicio && data_fim && data_inicio > data_fim) return { total: 0, registros: [] };
  const limite = Math.max(1, Math.min(Number(tamanho) || 10, 100));
  const atual = Math.max(1, Number(pagina) || 1);
  const termo = busca.trim();
  const consultar = (numero) => {
    let query = supabase.from("saidas")
      .select("id,descricao,categoria,valor_total,quantidade_parcelas,data_saida,parcelas_saidas(valor,data_pagamento)", { count: "exact" })
      .order("data_saida", { ascending: false }).order("descricao", { ascending: true }).order("id");
    if (termo) {
      const padrao = `%${termo.replace(/[\\%_]/g, "\\$&")}%`;
      const valor = interpretarValorBusca(termo);
      query = valor == null ? query.ilike("descricao", padrao)
        : query.or(`descricao.ilike.${JSON.stringify(padrao)},valor_total.eq.${valor}`);
    }
    if (data_inicio) query = query.gte("data_saida", data_inicio);
    if (data_fim) query = query.lte("data_saida", data_fim);
    query = query.range((numero - 1) * limite, numero * limite - 1);
    return signal ? query.abortSignal(signal) : query;
  };
  let result = await consultar(atual);
  // A filter or deletion can remove the last page before the new count arrives.
  if (result.error?.code === "PGRST103" && atual > 1) result = await consultar(1);
  if (result.error) throw new Error("Não foi possível carregar as notas. Tente novamente.");
  const total = result.count || 0;
  const ultima = Math.max(1, Math.ceil(total / limite));
  if (atual > ultima && total > 0) {
    result = await consultar(ultima);
    if (result.error) throw new Error("Não foi possível carregar as notas. Tente novamente.");
  }
  return { total: result.count || 0, registros: (result.data || []).map(resumirPagamentoNota) };
}

export function interpretarValorBusca(texto) {
  const valor = texto.trim().replace(/^R\$\s*/i, "").replace(/\s/g, "");
  if (!/^(?:\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)$/.test(valor)) return null;
  const normalizado = valor.includes(",") || /^\d{1,3}(?:\.\d{3})+$/.test(valor)
    ? valor.replace(/\./g, "").replace(",", ".") : valor;
  const numero = Number(normalizado);
  return Number.isFinite(numero) ? numero : null;
}

export function resumirPagamentoNota(nota) {
  const parcelas = nota.parcelas_saidas || [];
  let pago = 0, pendente = 0;
  for (const parcela of parcelas) {
    const centavos = Math.round(Number(parcela.valor || 0) * 100);
    if (parcela.data_pagamento) pago += centavos;
    else pendente += centavos;
  }
  if (!parcelas.length) pendente = Math.round(Number(nota.valor_total || 0) * 100);
  const { parcelas_saidas, ...dados } = nota;
  return { ...dados, valorPago: pago / 100, saldoPendente: pendente / 100,
    situacao: pendente === 0 ? "quitada" : pago > 0 ? "parcial" : "pendente" };
}
