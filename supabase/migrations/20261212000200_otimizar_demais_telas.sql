-- Otimizacao das demais listagens e indicadores. Execute no SQL Editor.
BEGIN;
CREATE OR REPLACE FUNCTION public.normalizar_busca_produto(p_texto text) RETURNS text LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $f$
 SELECT translate(lower(p_texto),'áàâãäéèêëíìîïóòôõöúùûüç','aaaaaeeeeiiiiooooouuuuc');
$f$;

CREATE OR REPLACE FUNCTION public.consultar_recebiveis_pagina(p_opcoes jsonb,p_pagina integer,p_tamanho integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $h$
WITH saldos AS MATERIALIZED (
 SELECT v.cliente_id,sum(p.valor) valor,min(p.data_vencimento) data_vencimento
 FROM public.parcelas p JOIN public.vendas v ON v.id=p.venda_id AND v.user_id=p.user_id
 WHERE p.user_id=auth.uid() AND p.data_pagamento IS NULL GROUP BY v.cliente_id
), registros AS MATERIALIZED (
 SELECT c.id,c.nome,c.telefone,s.valor,s.data_vencimento FROM saldos s JOIN public.clientes c ON c.id=s.cliente_id
 WHERE c.user_id=auth.uid() AND strpos(public.normalizar_busca_produto(c.nome),public.normalizar_busca_produto(trim(coalesce(p_opcoes->>'busca',''))))>0
), total AS (SELECT count(*) n FROM registros), pagina AS (
 SELECT * FROM registros ORDER BY data_vencimento,nome,id LIMIT greatest(1,least(p_tamanho,100))
 OFFSET (SELECT (least(greatest(1,p_pagina),greatest(1,ceil(n::numeric/greatest(1,least(p_tamanho,100)))::int))-1)*greatest(1,least(p_tamanho,100)) FROM total)
) SELECT jsonb_build_object('total',total.n,'registros',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'cliente_id',r.id,'valor',r.valor,'data_vencimento',r.data_vencimento,'vendas',jsonb_build_object('clientes',jsonb_build_object('nome',r.nome,'telefone',r.telefone)))) FROM pagina r),'[]'::jsonb)) FROM total;
$h$;
REVOKE ALL ON FUNCTION public.consultar_recebiveis_pagina(jsonb,integer,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.consultar_recebiveis_pagina(jsonb,integer,integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.consultar_registros_pagina(p_tipo text,p_opcoes jsonb DEFAULT '{}'::jsonb,p_pagina integer DEFAULT 1,p_tamanho integer DEFAULT 10)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $f$
SELECT CASE WHEN p_tipo='receber' THEN public.consultar_recebiveis_pagina(p_opcoes,p_pagina,p_tamanho) ELSE (
WITH c AS (SELECT auth.uid() usuario,public.normalizar_busca_produto(trim(coalesce(p_opcoes->>'busca',''))) busca,
 greatest(1,least(coalesce(p_tamanho,10),100)) tamanho,greatest(1,coalesce(p_pagina,1)) pagina),
 registros AS (
 SELECT cli.id::text chave,cli.nome ordem,''::text data,cli.nome||' '||coalesce(cli.telefone,'')||' '||coalesce(cli.observacao,'') texto,to_jsonb(cli) registro
 FROM public.clientes cli,c WHERE p_tipo='clientes' AND cli.user_id=c.usuario
 UNION ALL
 SELECT e.id::text,e.id::text,e.data_entrada::text,coalesce(p.referencia,'')||' '||coalesce(p.descricao,'')||' '||coalesce(e.observacao,''),
 to_jsonb(e)||jsonb_build_object('produto',jsonb_build_object('referencia',p.referencia,'descricao',p.descricao))
 FROM public.entradas_estoque e JOIN public.produtos p ON p.id=e.produto_id AND p.user_id=e.user_id,c
 WHERE p_tipo='entradas' AND e.user_id=c.usuario
 UNION ALL
 SELECT v.id::text,v.id::text,v.data_venda::text,coalesce(cli.nome,''),
 to_jsonb(v)||jsonb_build_object('clientes',jsonb_build_object('id',cli.id,'nome',cli.nome,'observacao',cli.observacao),'saldoPendente',s.saldo,'parcelas',jsonb_build_array(jsonb_build_object('valor',s.saldo,'data_pagamento',null)))
 FROM public.vendas v JOIN public.clientes cli ON cli.id=v.cliente_id AND cli.user_id=v.user_id
 CROSS JOIN LATERAL (SELECT coalesce(sum(p.valor),0) saldo FROM public.parcelas p WHERE p.venda_id=v.id AND p.user_id=v.user_id AND p.data_pagamento IS NULL) s,c
 WHERE p_tipo='vendas' AND v.user_id=c.usuario AND (coalesce(p_opcoes->>'cliente_id','')='' OR v.cliente_id::text=p_opcoes->>'cliente_id')
 AND (coalesce(p_opcoes->>'situacao','todas')='todas' OR (p_opcoes->>'situacao'='pendentes' AND s.saldo>0) OR (p_opcoes->>'situacao'='quitadas' AND s.saldo=0))
 UNION ALL
 SELECT p.id::text,p.id::text,p.data_pagamento::text,coalesce(cli.nome,''),to_jsonb(p)||jsonb_build_object('tipo','receive','nome',cli.nome,'vendas',jsonb_build_object('data_venda',v.data_venda))
 FROM public.parcelas p JOIN public.vendas v ON v.id=p.venda_id AND v.user_id=p.user_id JOIN public.clientes cli ON cli.id=v.cliente_id AND cli.user_id=p.user_id,c
 WHERE p_tipo='baixas' AND p.user_id=c.usuario AND p.data_pagamento IS NOT NULL AND coalesce(p_opcoes->>'tipo','todos') IN ('todos','receive') AND (coalesce(p_opcoes->>'cliente_id','')='' OR v.cliente_id::text=p_opcoes->>'cliente_id')
 UNION ALL
 SELECT p.id::text,p.id::text,p.data_pagamento::text,s.descricao,to_jsonb(p)||jsonb_build_object('tipo','pay','nome',s.descricao)
 FROM public.parcelas_saidas p JOIN public.saidas s ON s.id=p.saida_id AND s.user_id=p.user_id,c
 WHERE p_tipo='baixas' AND p.user_id=c.usuario AND p.data_pagamento IS NOT NULL AND coalesce(p_opcoes->>'tipo','todos') IN ('todos','pay') AND coalesce(p_opcoes->>'cliente_id','')=''
 UNION ALL
 SELECT p.id::text,p.id::text,''::text,s.descricao,to_jsonb(p)||jsonb_build_object('saidas',jsonb_build_object('descricao',s.descricao))
 FROM public.parcelas_saidas p JOIN public.saidas s ON s.id=p.saida_id AND s.user_id=p.user_id,c
 WHERE p_tipo='pagar' AND p.user_id=c.usuario AND p.data_pagamento IS NULL
 UNION ALL
 SELECT s.id::text,s.id::text,s.data_saida::text,s.descricao,to_jsonb(s) FROM public.saidas s,c WHERE p_tipo='saidas' AND s.user_id=c.usuario
 ), filtrados AS MATERIALIZED (
 SELECT r.* FROM registros r,c WHERE c.busca='' OR strpos(public.normalizar_busca_produto(r.texto),c.busca)>0
 OR (p_tipo='entradas' AND regexp_replace(c.busca,'[^a-z0-9]','','g')<>'' AND strpos(regexp_replace(public.normalizar_busca_produto(r.registro->'produto'->>'referencia'),'[^a-z0-9]','','g'),regexp_replace(c.busca,'[^a-z0-9]','','g'))>0)
 ), n AS (SELECT count(*) total FROM filtrados), pagina AS (
 SELECT * FROM filtrados ORDER BY CASE WHEN p_tipo IN ('receber','pagar') THEN registro->>'data_vencimento' ELSE '' END, data DESC,ordem,chave
 LIMIT (SELECT tamanho FROM c) OFFSET (SELECT (least(c.pagina,greatest(1,ceil(n.total::numeric/c.tamanho)::integer))-1)*c.tamanho FROM c,n)
 ) SELECT jsonb_build_object('total',n.total,'registros',coalesce((SELECT jsonb_agg(registro) FROM pagina),'[]'::jsonb)) FROM n) END;
$f$;
REVOKE ALL ON FUNCTION public.consultar_registros_pagina(text,jsonb,integer,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.consultar_registros_pagina(text,jsonb,integer,integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.consultar_resumo_gestao(p_inicio date,p_fim date)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $f$
WITH c AS (SELECT auth.uid() usuario,(now() AT TIME ZONE 'America/Sao_Paulo')::date hoje),
 vendas AS (SELECT coalesce(sum(valor_total),0) total,count(*) quantidade FROM public.vendas,c WHERE user_id=c.usuario AND data_venda BETWEEN p_inicio AND p_fim),
 saidas AS (SELECT coalesce(sum(valor_total),0) total FROM public.saidas,c WHERE user_id=c.usuario AND data_saida BETWEEN p_inicio AND p_fim),
 receber AS (SELECT coalesce(sum(valor) FILTER(WHERE data_pagamento IS NULL),0) saldo,count(*) FILTER(WHERE data_pagamento IS NULL) quantidade,count(DISTINCT v.cliente_id) FILTER(WHERE data_pagamento IS NULL) clientes,
 coalesce(sum(valor) FILTER(WHERE data_pagamento BETWEEN p_inicio AND p_fim),0) recebido,count(*) FILTER(WHERE data_pagamento BETWEEN p_inicio AND p_fim) recebimentos,
 count(*) FILTER(WHERE data_pagamento IS NULL AND data_vencimento<c.hoje) vencidas
 FROM public.parcelas p JOIN public.vendas v ON v.id=p.venda_id AND v.user_id=p.user_id,c WHERE p.user_id=c.usuario),
 pagar AS (SELECT coalesce(sum(valor) FILTER(WHERE data_pagamento IS NULL),0) saldo,count(*) FILTER(WHERE data_pagamento IS NULL) quantidade,
 coalesce(sum(valor) FILTER(WHERE data_pagamento BETWEEN p_inicio AND p_fim),0) pago,count(*) FILTER(WHERE data_pagamento BETWEEN p_inicio AND p_fim) pagamentos,
 count(*) FILTER(WHERE data_pagamento IS NULL AND data_vencimento<c.hoje) vencidas FROM public.parcelas_saidas,c WHERE user_id=c.usuario),
 estoque AS (SELECT coalesce(sum(quantidade_estoque),0) quantidade,count(*) FILTER(WHERE quantidade_estoque<=estoque_minimo) baixo FROM public.produtos,c WHERE user_id=c.usuario AND ativo),
 lotes AS (SELECT coalesce(sum(quantidade_disponivel*custo_unitario),0) custo FROM public.entradas_estoque,c WHERE user_id=c.usuario AND quantidade_disponivel>0)
 SELECT jsonb_build_object('salesThisMonth',vendas.total,'salesCount',vendas.quantidade,'receivable',receber.saldo,'receivableCount',receber.quantidade,'receivableClients',receber.clientes,'payable',pagar.saldo,'payableCount',pagar.quantidade,
 'received',receber.recebido,'receivedCount',receber.recebimentos,'paid',pagar.pago,'paidCount',pagar.pagamentos,'expenses',saidas.total,'stockQuantity',estoque.quantidade,'stockValue',lotes.custo,'lowStockCount',estoque.baixo,'overdueCount',receber.vencidas+pagar.vencidas,
 'recentSales',coalesce((SELECT jsonb_agg(to_jsonb(recentes)) FROM (SELECT v.id,v.valor_total,v.data_venda,jsonb_build_object('nome',cli.nome) clientes FROM public.vendas v JOIN public.clientes cli ON cli.id=v.cliente_id AND cli.user_id=v.user_id,c WHERE v.user_id=c.usuario AND v.data_venda BETWEEN p_inicio AND p_fim ORDER BY v.data_venda DESC,v.id LIMIT 5) recentes),'[]'::jsonb))
 FROM vendas,saidas,receber,pagar,estoque,lotes;
$f$;
REVOKE ALL ON FUNCTION public.consultar_resumo_gestao(date,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.consultar_resumo_gestao(date,date) TO authenticated;
CREATE INDEX IF NOT EXISTS idx_parcelas_usuario_venda_pagamento ON public.parcelas(user_id,venda_id,data_pagamento);
CREATE INDEX IF NOT EXISTS idx_vendas_usuario_data_id ON public.vendas(user_id,data_venda DESC,id);
CREATE INDEX IF NOT EXISTS idx_clientes_usuario_nome_id ON public.clientes(user_id,nome,id);
CREATE INDEX IF NOT EXISTS idx_entradas_usuario_data_id ON public.entradas_estoque(user_id,data_entrada DESC,id);
CREATE INDEX IF NOT EXISTS idx_vendas_usuario_cliente_id ON public.vendas(user_id,cliente_id,id);
NOTIFY pgrst,'reload schema';

CREATE OR REPLACE FUNCTION public.consultar_opcoes_venda() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $f$
SELECT jsonb_build_object('clientes',coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.id,'nome',c.nome,'observacao',c.observacao) ORDER BY c.nome,c.id) FROM public.clientes c WHERE c.user_id=auth.uid() AND c.ativo),'[]'::jsonb),
'produtos',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'referencia',p.referencia,'descricao',p.descricao,'quantidade_estoque',p.quantidade_estoque,'preco_sugerido',(SELECT e.preco_sugerido FROM public.entradas_estoque e WHERE e.user_id=p.user_id AND e.produto_id=p.id AND e.quantidade_disponivel>0 ORDER BY e.data_entrada DESC,e.id DESC LIMIT 1)) ORDER BY p.referencia,p.id) FROM public.produtos p WHERE p.user_id=auth.uid() AND p.ativo AND p.quantidade_estoque>0),'[]'::jsonb));
$f$;
REVOKE ALL ON FUNCTION public.consultar_opcoes_venda() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.consultar_opcoes_venda() TO authenticated;
NOTIFY pgrst,'reload schema';

CREATE OR REPLACE FUNCTION public.consultar_resumo_cliente(p_cliente_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $c$
 SELECT jsonb_build_object('totalVendas',(SELECT coalesce(sum(v.valor_total),0) FROM public.vendas v WHERE v.user_id=c.user_id AND v.cliente_id=c.id),
 'totalRecebido',(SELECT coalesce(sum(p.valor),0) FROM public.parcelas p JOIN public.vendas v ON v.id=p.venda_id AND v.user_id=p.user_id WHERE p.user_id=c.user_id AND v.cliente_id=c.id AND p.data_pagamento IS NOT NULL),
 'saldoAberto',(SELECT coalesce(sum(p.valor),0) FROM public.parcelas p JOIN public.vendas v ON v.id=p.venda_id AND v.user_id=p.user_id WHERE p.user_id=c.user_id AND v.cliente_id=c.id AND p.data_pagamento IS NULL))
 FROM public.clientes c WHERE c.id=p_cliente_id AND c.user_id=auth.uid();
$c$;
REVOKE ALL ON FUNCTION public.consultar_resumo_cliente(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.consultar_resumo_cliente(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';


CREATE OR REPLACE FUNCTION public.consultar_resumo_financeiro(p_inicio date,p_fim date)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $g$
 WITH receber AS(SELECT coalesce(sum(p.valor) FILTER(WHERE p.data_pagamento IS NULL),0) saldo,count(DISTINCT v.cliente_id) FILTER(WHERE p.data_pagamento IS NULL) clientes,coalesce(sum(p.valor) FILTER(WHERE p.data_pagamento BETWEEN p_inicio AND p_fim),0) recebido,count(*) FILTER(WHERE p.data_pagamento BETWEEN p_inicio AND p_fim) recebimentos FROM public.parcelas p JOIN public.vendas v ON v.id=p.venda_id AND v.user_id=p.user_id WHERE p.user_id=auth.uid()),
 pagar AS(SELECT coalesce(sum(valor) FILTER(WHERE data_pagamento IS NULL),0) saldo,count(*) FILTER(WHERE data_pagamento IS NULL) quantidade,coalesce(sum(valor) FILTER(WHERE data_pagamento BETWEEN p_inicio AND p_fim),0) pago,count(*) FILTER(WHERE data_pagamento BETWEEN p_inicio AND p_fim) pagamentos FROM public.parcelas_saidas WHERE user_id=auth.uid())
 SELECT jsonb_build_object('receivable',receber.saldo,'receivableClients',receber.clientes,'received',receber.recebido,'receivedCount',receber.recebimentos,'payable',pagar.saldo,'payableCount',pagar.quantidade,'paid',pagar.pago,'paidCount',pagar.pagamentos) FROM receber,pagar;
$g$;
REVOKE ALL ON FUNCTION public.consultar_resumo_financeiro(date,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.consultar_resumo_financeiro(date,date) TO authenticated;
CREATE OR REPLACE FUNCTION public.consultar_resumo_relatorios(p_inicio date,p_fim date)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $r$
 SELECT jsonb_build_object(
 'salesThisMonth',(SELECT coalesce(sum(valor_total),0) FROM public.vendas WHERE user_id=auth.uid() AND data_venda BETWEEN p_inicio AND p_fim),
 'expenses',(SELECT coalesce(sum(valor_total),0) FROM public.saidas WHERE user_id=auth.uid() AND data_saida BETWEEN p_inicio AND p_fim),
 'received',(SELECT coalesce(sum(valor),0) FROM public.parcelas WHERE user_id=auth.uid() AND data_pagamento BETWEEN p_inicio AND p_fim),
 'paid',(SELECT coalesce(sum(valor),0) FROM public.parcelas_saidas WHERE user_id=auth.uid() AND data_pagamento BETWEEN p_inicio AND p_fim),
 'stockQuantity',(SELECT coalesce(sum(quantidade_estoque),0) FROM public.produtos WHERE user_id=auth.uid() AND ativo));
$r$;
REVOKE ALL ON FUNCTION public.consultar_resumo_relatorios(date,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.consultar_resumo_relatorios(date,date) TO authenticated;
CREATE INDEX IF NOT EXISTS idx_parcelas_usuario_data_pagamento ON public.parcelas(user_id,data_pagamento) WHERE data_pagamento IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_parcelas_saidas_usuario_data_pagamento ON public.parcelas_saidas(user_id,data_pagamento) WHERE data_pagamento IS NOT NULL;
NOTIFY pgrst,'reload schema';
COMMIT;
