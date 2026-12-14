-- Agregacoes da nova Visao geral. Pode ser executado novamente.
BEGIN;
CREATE OR REPLACE FUNCTION public.consultar_analises_painel(p_mes date)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $f$
WITH config AS (
 SELECT auth.uid() usuario,date_trunc('month',p_mes)::date inicio,
 (date_trunc('month',p_mes)+interval '1 month - 1 day')::date fim,
 (date_trunc('month',p_mes)-interval '5 months')::date historico
), vendas AS MATERIALIZED (
 SELECT v.valor_total,v.data_venda FROM public.vendas v,config c
 WHERE v.user_id=c.usuario AND v.data_venda BETWEEN c.historico AND c.fim
), despesas AS MATERIALIZED (
 SELECT s.valor_total,s.data_saida,s.categoria FROM public.saidas s,config c
 WHERE s.user_id=c.usuario AND s.data_saida BETWEEN c.historico AND c.fim
), recebimentos AS MATERIALIZED (
 SELECT p.valor,p.data_pagamento FROM public.parcelas p,config c
 WHERE p.user_id=c.usuario AND p.data_pagamento BETWEEN c.inicio AND c.fim
), pagamentos AS MATERIALIZED (
 SELECT p.valor,p.data_pagamento FROM public.parcelas_saidas p,config c
 WHERE p.user_id=c.usuario AND p.data_pagamento BETWEEN c.inicio AND c.fim
), produtos AS MATERIALIZED (
 SELECT p.id,p.quantidade_estoque FROM public.produtos p,config c
 WHERE p.user_id=c.usuario AND p.ativo AND p.quantidade_estoque>0
), lotes AS (
 SELECT e.produto_id,max(e.preco_sugerido) preco,
 coalesce(sum(e.quantidade_disponivel*e.custo_unitario),0) custo
 FROM public.entradas_estoque e JOIN produtos p ON p.id=e.produto_id,config c
 WHERE e.user_id=c.usuario GROUP BY e.produto_id
), estoque AS (
 SELECT coalesce(sum(p.quantidade_estoque*coalesce(l.preco,0)),0) estimado,
 coalesce(sum(l.custo),0) custo,coalesce(sum(p.quantidade_estoque),0) quantidade,
 coalesce(sum(p.quantidade_estoque) FILTER(WHERE l.preco IS NULL),0) "semPreco",count(*) referencias
 FROM produtos p LEFT JOIN lotes l ON l.produto_id=p.id
), meses AS (
 SELECT m::date mes FROM config c CROSS JOIN LATERAL generate_series(c.historico,c.inicio,interval '1 month') m
), dias AS (
 SELECT d::date dia FROM config c CROSS JOIN LATERAL generate_series(c.inicio,c.fim,interval '1 day') d
)
SELECT jsonb_build_object(
 'historico',(SELECT jsonb_agg(jsonb_build_object('mes',to_char(m.mes,'YYYY-MM'),
 'vendas',coalesce((SELECT sum(v.valor_total) FROM vendas v WHERE v.data_venda>=m.mes AND v.data_venda<(m.mes+interval '1 month')),0),
 'despesas',coalesce((SELECT sum(s.valor_total) FROM despesas s WHERE s.data_saida>=m.mes AND s.data_saida<(m.mes+interval '1 month')),0)) ORDER BY m.mes) FROM meses m),
 'dias',(SELECT jsonb_agg(jsonb_build_object('data',d.dia,'recebido',coalesce((SELECT sum(r.valor) FROM recebimentos r WHERE r.data_pagamento=d.dia),0),
 'pago',coalesce((SELECT sum(p.valor) FROM pagamentos p WHERE p.data_pagamento=d.dia),0)) ORDER BY d.dia) FROM dias d),
 'categorias',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.valor DESC,s.categoria) FROM (
 SELECT d.categoria,sum(d.valor_total) valor FROM despesas d,config c WHERE d.data_saida BETWEEN c.inicio AND c.fim GROUP BY d.categoria) s),'[]'::jsonb),
 'estoque',(SELECT to_jsonb(e) FROM estoque e));
$f$;
REVOKE ALL ON FUNCTION public.consultar_analises_painel(date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.consultar_analises_painel(date) TO authenticated;
CREATE INDEX IF NOT EXISTS idx_saidas_usuario_data_id ON public.saidas(user_id,data_saida,id);
CREATE INDEX IF NOT EXISTS idx_lotes_usuario_produto ON public.entradas_estoque(user_id,produto_id);
NOTIFY pgrst,'reload schema';
COMMIT;
