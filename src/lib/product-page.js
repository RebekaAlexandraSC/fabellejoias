import { listarTodos } from "./listar-todos";
import { produtoCorrespondeBusca } from "./product-search";
import { prepararProdutoEstoque } from "./stock-prices";
import { paginar } from "./list-pagination";
export async function consultarProdutosPagina(supabase, { modo, busca, pagina, tamanho, signal }) {
  let request = supabase.rpc("consultar_produtos_pagina", { p_modo: modo, p_busca: busca, p_pagina: pagina, p_tamanho: tamanho });
  if (signal) request = request.abortSignal(signal);
  const { data, error } = await request;
  if (!error) return data;
  if (!["PGRST202","42883"].includes(error.code)) throw new Error("Não foi possível carregar os produtos. Tente novamente.");
  // Compatibilidade temporaria antes de aplicar a migracao; mantem a busca completa.
  let campos="id,referencia,descricao,categoria_id,imagem_url,estoque_minimo,quantidade_estoque,ativo,categorias(nome)";
  if (modo==='estoque') campos+=",entradas_estoque(id,custo_unitario,preco_sugerido,quantidade_disponivel,data_entrada)";
  const result=await listarTodos(()=>{
    let query=supabase.from("produtos").select(campos).order("referencia").order("id");
    if(modo==='estoque') query=query.eq("ativo",true).gt("quantidade_estoque",0);
    return signal ? query.abortSignal(signal) : query;
  });
  if(result.error) throw new Error("Não foi possível carregar os produtos. Tente novamente.");
  const filtrados=result.data.filter(p=>produtoCorrespondeBusca(p,busca));
  const produtos=paginar(filtrados,pagina,tamanho).itens;
  return { total:filtrados.length, produtos:modo==='estoque'?produtos.map(prepararProdutoEstoque):produtos, compatibilidade:true };
}
