import { normalizarBusca } from "./list-pagination";

export function padraoNomeCliente(busca) {
  const letras = { a: "[aáàâãä]", e: "[eéèêë]", i: "[iíìîï]", o: "[oóòôõö]", u: "[uúùûü]", c: "[cç]" };
  return Array.from(normalizarBusca(busca).trim()).map(char =>
    letras[char] || (/\s/.test(char) ? "\\s+" : char.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  ).join("");
}

export async function consultarClientesPagina(supabase, opcoes, pagina, tamanho, signal) {
  const termo = (opcoes.busca || "").trim();
  const limite = Math.max(1, Math.min(Number(tamanho) || 10, 100));
  const atual = Math.max(1, Number(pagina) || 1);
  const consultar = numero => {
    let query = supabase.from("clientes")
      .select("id,nome,telefone,observacao,ativo,created_at", { count: "exact" })
      .order("nome").order("id");
    if (termo) {
      const nome = padraoNomeCliente(termo);
      const digitos = /^[+\d()\s.-]+$/.test(termo) ? termo.replace(/\D/g, "") : "";
      query = digitos ? query.or(`nome.imatch.${JSON.stringify(nome)},telefone.imatch.${JSON.stringify(digitos.split("").join("[^0-9]*"))}`)
        : query.filter("nome", "imatch", nome);
    }
    query = query.range((numero - 1) * limite, numero * limite - 1);
    return signal ? query.abortSignal(signal) : query;
  };
  let result = await consultar(atual);
  if (result.error?.code === "PGRST103" && atual > 1) result = await consultar(1);
  if (result.error) throw new Error("Não foi possível carregar as clientes. Tente novamente.");
  const ultima = Math.max(1, Math.ceil((result.count || 0) / limite));
  if (atual > ultima && result.count > 0) {
    result = await consultar(ultima);
    if (result.error) throw new Error("Não foi possível carregar as clientes. Tente novamente.");
  }
  return { total: result.count || 0, registros: result.data || [] };
}
