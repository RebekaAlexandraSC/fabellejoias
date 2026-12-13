import { listarTodos } from './listar-todos';
import { paginar, normalizarBusca, saldoPendente } from './list-pagination';
import { agruparDebitosPorCliente } from './customer-debt';
import { consultarNotasPagina } from './expense-page';
import { consultarClientesPagina } from './customer-page';
export async function consultarRegistros(supabase,tipo,opcoes,pagina,tamanho,signal) {
 if(tipo==='clientes')return consultarClientesPagina(supabase,opcoes,pagina,tamanho,signal);
 if(tipo==='saidas')return consultarNotasPagina(supabase,opcoes,pagina,tamanho,signal);
 let req=supabase.rpc('consultar_registros_pagina',{p_tipo:tipo,p_opcoes:opcoes,p_pagina:pagina,p_tamanho:tamanho});
 if(signal)req=req.abortSignal(signal);
 const {data,error}=await req;
 if(!error)return data;
 if(!['PGRST202','42883'].includes(error.code))throw new Error('Não foi possível carregar os dados. Tente novamente.');
 const campos={clientes:['clientes','id,nome,telefone,observacao,ativo,created_at','nome'],entradas:['entradas_estoque','id,produto_id,quantidade,quantidade_disponivel,custo_unitario,preco_sugerido,data_entrada,observacao,produtos(referencia,descricao)','id'],vendas:['vendas','id,cliente_id,valor_total,data_venda,observacao,clientes(id,nome,observacao),parcelas(valor,data_pagamento)','id'],receber:['parcelas','id,valor,data_vencimento,vendas(cliente_id,clientes(nome,telefone))','id'],pagar:['parcelas_saidas','id,valor,data_vencimento,saidas(descricao)','id'],saidas:['saidas','id,descricao,categoria,valor_total,quantidade_parcelas,data_saida','id']};
 const buscar=async(tabela,select,order,pago=null)=>{
  const result=await listarTodos(()=>{let q=supabase.from(tabela).select(select).order(order);if(pago===true)q=q.not('data_pagamento','is',null);if(pago===false)q=q.is('data_pagamento',null);return signal?q.abortSignal(signal):q;});
  if(result.error)throw new Error('Não foi possível carregar os dados. Tente novamente.');return result.data;
 };
 let rows;
 if(tipo==='baixas'){
  const [a,b]=await Promise.all([buscar('parcelas','id,numero,valor,data_vencimento,data_pagamento,vendas(cliente_id,data_venda,clientes(nome))','id',true),buscar('parcelas_saidas','id,numero,valor,data_vencimento,data_pagamento,saidas(descricao)','id',true)]);
  rows=[...a.map(p=>({...p,tipo:'receive',nome:p.vendas?.clientes?.nome||'Cliente'})),...b.map(p=>({...p,tipo:'pay',nome:p.saidas?.descricao||'Saída'}))].filter(p=>!opcoes.tipo||opcoes.tipo==='todos'||p.tipo===opcoes.tipo);
 } else {const [t,s,o]=campos[tipo];rows=await buscar(t,s,o,['receber','pagar'].includes(tipo)?false:null);}
 if(tipo==='receber')rows=agruparDebitosPorCliente(rows);
 if(tipo==='entradas')rows=rows.map(r=>({...r,produto:r.produtos}));
 if(tipo==='vendas')rows=rows.map(r=>({...r,saldoPendente:saldoPendente(r.parcelas)})).filter(r=>(!opcoes.cliente_id||r.cliente_id===opcoes.cliente_id)&&(!opcoes.situacao||opcoes.situacao==='todas'||(opcoes.situacao==='pendentes'?r.saldoPendente>0:r.saldoPendente===0)));
 if(tipo==='baixas' && opcoes.cliente_id)rows=rows.filter(r=>r.vendas?.cliente_id===opcoes.cliente_id);
 const termo=normalizarBusca(opcoes.busca||'').trim();
 rows=rows.filter(r=>normalizarBusca([r.nome,r.telefone,r.observacao,r.produto?.referencia,r.produto?.descricao,r.clientes?.nome,r.descricao].filter(Boolean).join(' ')).includes(termo));
 rows.sort((a,b)=>(tipo==='clientes'?a.nome.localeCompare(b.nome,'pt-BR'):tipo==='receber'||tipo==='pagar'?a.data_vencimento.localeCompare(b.data_vencimento):String(b.data_pagamento||b.data_venda||b.data_entrada||b.data_saida||'').localeCompare(String(a.data_pagamento||a.data_venda||a.data_entrada||a.data_saida||'')))||a.id.localeCompare(b.id));
 return {total:rows.length,registros:paginar(rows,pagina,tamanho).itens};
}
