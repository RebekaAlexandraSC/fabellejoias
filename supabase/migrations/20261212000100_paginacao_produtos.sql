-- Paginacao e precos calculados no banco, somente para os itens da pagina atual.
BEGIN;
CREATE OR REPLACE FUNCTION public.normalizar_busca_produto(p_texto text)
RETURNS text LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $f$
 SELECT translate(lower(p_texto),'áàâãäéèêëíìîïóòôõöúùûüç','aaaaaeeeeiiiiooooouuuuc');
$f$;
CREATE OR REPLACE FUNCTION public.consultar_produtos_pagina(p_modo text DEFAULT 'produtos',p_busca text DEFAULT '',p_pagina integer DEFAULT 1,p_tamanho integer DEFAULT 10)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $f$
 WITH config AS (
   SELECT auth.uid() AS usuario, public.normalizar_busca_produto(trim(coalesce(p_busca,''))) AS termo,
     greatest(1,least(coalesce(p_tamanho,10),100)) AS tamanho, greatest(1,coalesce(p_pagina,1)) AS pagina
 ), filtrados AS MATERIALIZED (
   SELECT p.* FROM public.produtos p CROSS JOIN config c
   WHERE p.user_id=c.usuario AND (p_modo='produtos' OR (p_modo='estoque' AND p.ativo AND p.quantidade_estoque>0))
     AND (c.termo='' OR NOT EXISTS (
       SELECT 1 FROM regexp_split_to_table(c.termo,'\s+') palavra
       WHERE strpos(public.normalizar_busca_produto(p.referencia||' '||coalesce(p.descricao,'')),palavra)=0
     ) OR (regexp_replace(c.termo,'[^a-z0-9]','','g')<>'' AND strpos(regexp_replace(public.normalizar_busca_produto(p.referencia),'[^a-z0-9]','','g'),regexp_replace(c.termo,'[^a-z0-9]','','g'))>0))
 ), contagem AS (SELECT count(*) AS total FROM filtrados), pagina AS (
   SELECT p.* FROM filtrados p ORDER BY referencia,id LIMIT (SELECT tamanho FROM config)
   OFFSET (SELECT (least(c.pagina,greatest(1,ceil(n.total::numeric/c.tamanho)::integer))-1)*c.tamanho FROM config c CROSS JOIN contagem n)
 )
 SELECT jsonb_build_object('total',n.total,'produtos',coalesce((
   SELECT jsonb_agg(jsonb_build_object('id',p.id,'referencia',p.referencia,'descricao',p.descricao,'categoria_id',p.categoria_id,'imagem_url',p.imagem_url,'estoque_minimo',p.estoque_minimo,'quantidade_estoque',p.quantidade_estoque,'ativo',p.ativo,
     'categorias',(SELECT jsonb_build_object('nome',cat.nome) FROM public.categorias cat WHERE cat.id=p.categoria_id AND cat.user_id=p.user_id),
     'custo_unitario',CASE WHEN p_modo='estoque' THEN (SELECT e.custo_unitario FROM public.entradas_estoque e WHERE e.produto_id=p.id AND e.user_id=p.user_id AND e.quantidade_disponivel>0 ORDER BY e.data_entrada,e.id LIMIT 1) END,
     'valor_venda',CASE WHEN p_modo='estoque' THEN (SELECT max(e.preco_sugerido) FROM public.entradas_estoque e WHERE e.produto_id=p.id AND e.user_id=p.user_id) END
   ) ORDER BY p.referencia,p.id) FROM pagina p
 ),'[]'::jsonb)) FROM contagem n;
$f$;
REVOKE ALL ON FUNCTION public.consultar_produtos_pagina(text,text,integer,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.consultar_produtos_pagina(text,text,integer,integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.normalizar_busca_produto(text) TO authenticated;
CREATE INDEX IF NOT EXISTS idx_produtos_usuario_referencia_id ON public.produtos(user_id,referencia,id);
CREATE INDEX IF NOT EXISTS idx_produtos_disponiveis_usuario_referencia ON public.produtos(user_id,referencia,id) WHERE ativo AND quantidade_estoque>0;
NOTIFY pgrst,'reload schema';
COMMIT;
