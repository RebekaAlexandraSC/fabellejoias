"use client";
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { consultarRegistros } from '@/lib/record-page';
import { useViewportPagination } from '@/hooks/use-viewport-pagination';
export function useRemoteRecords(tipo,opcoes={},versao=0,altura=77,tamanhoFixo=null,enabled=true) {
 const [dados,setDados]=useState([]),[total,setTotal]=useState(0),[erro,setErro]=useState(''),[carregando,setCarregando]=useState(enabled),[tentativa,setTentativa]=useState(0);
 const chave=JSON.stringify(opcoes),[filtro,setFiltro]=useState(chave);
 useEffect(()=>{const t=setTimeout(()=>setFiltro(chave),200);return()=>clearTimeout(t);},[chave]);
 const pagination=useViewportPagination(dados,filtro,altura,total,tamanhoFixo);
 useEffect(()=>{
  if(!enabled)return;
  let ativo=true;const controller=new AbortController();setCarregando(true);
  const timer=setTimeout(async()=>{try{const r=await consultarRegistros(createClient(),tipo,JSON.parse(filtro),pagination.paginaAtual,pagination.tamanho,controller.signal);if(ativo){setDados(r.registros);setTotal(r.total);setErro('');}}catch(error){if(ativo)setErro(error.message||'Não foi possível carregar os dados.');}finally{if(ativo)setCarregando(false);}},60);
  return()=>{ativo=false;clearTimeout(timer);controller.abort();};
 },[tipo,filtro,pagination.paginaAtual,pagination.tamanho,versao,tentativa,enabled]);
 return {dados,total,erro,carregando:carregando||chave!==filtro,pagination,recarregar:()=>setTentativa(v=>v+1)};
}
