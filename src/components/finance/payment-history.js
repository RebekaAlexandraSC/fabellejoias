"use client";
import { ListLoading } from "@/components/ui/list-loading";
import { useEffect, useRef, useState } from "react";
import { useRemoteRecords } from "@/hooks/use-remote-records";
import { ListPagination } from "@/components/ui/list-pagination";
const dinheiro = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export function PaymentHistory({ versao = 0, onUndo, busy, feedback, tipoFixo }) {
  const feedbackRef = useRef(null);
  useEffect(() => {
    if (feedback) {
      feedbackRef.current?.focus({ preventScroll: true });
      feedbackRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [feedback]);
  const [busca, setBusca] = useState("");
  const [tipo, setTipo] = useState("todos");
  const [aberto,setAberto]=useState(false);
  const tipoSelecionado = tipoFixo || tipo;
  const entrada = tipoSelecionado === "receive";
  const lista=useRemoteRecords("baixas",{busca,tipo:tipoSelecionado},versao,77,10,aberto);
  const items=lista.dados,erro=lista.erro,filtrados=items,resultado=lista.pagination;
  return <section className="mt-7 rounded-2xl border border-[#ebe8e5] bg-white">
    <header className="flex flex-col gap-4 border-b border-[#f0edeb] p-5 lg:flex-row lg:items-center lg:justify-between">
      <div><h2 className="font-semibold text-[#292524]">{tipoFixo ? entrada ? "Histórico de recebimentos" : "Histórico de pagamentos" : "Histórico de baixas"}</h2><p className="mt-1 text-sm text-[#918b87]">{tipoFixo ? entrada ? "Consulte os valores recebidos ou desfaça um recebimento." : "Consulte os valores pagos ou desfaça um pagamento." : "Consulte os valores recebidos e pagos ou desfaça uma baixa."}</p></div>
      <div className="flex flex-col gap-3 sm:flex-row">
        {!tipoFixo && <label><span className="sr-only">Tipo de baixa</span><select value={tipo} onChange={(event) => { setTipo(event.target.value); }} className="w-full rounded-xl border border-[#e4dfdb] bg-[#faf9f8] px-3 py-2.5 text-sm"><option value="todos">Todas as baixas</option><option value="receive">Recebimentos</option><option value="pay">Pagamentos</option></select></label>}
        <label><span className="sr-only">{tipoFixo ? entrada ? "Buscar cliente" : "Buscar saída" : "Buscar cliente ou saída"}</span><input type="search" value={busca} onChange={(event) => { setBusca(event.target.value); }} placeholder={tipoFixo ? entrada ? "Buscar cliente" : "Buscar saída" : "Buscar cliente ou saída"} className="w-full rounded-xl border border-[#e4dfdb] bg-[#faf9f8] px-3 py-2.5 text-sm" /></label>
      </div>
    </header>
    {!aberto ? <button type="button" onClick={()=>setAberto(true)} className="m-5 rounded-xl border border-[#ded8d4] px-4 py-2.5 text-sm font-semibold text-[#9b6d64]">Consultar histórico de baixas</button> : <>
    <button type="button" onClick={()=>setAberto(false)} className="m-4 text-xs font-semibold text-[#9b6d64]">Recolher histórico</button>
    <ListLoading loading={lista.carregando} label="Carregando histórico...">
    {feedback && <p ref={feedbackRef} tabIndex={-1} role={feedback.erro ? "alert" : "status"} className={"m-4 rounded-xl p-4 text-sm outline-none " + (feedback.erro ? "bg-[#fff5ed] text-[#ad5847]" : "bg-[#eaf5ee] text-[#4f8c6d]")}>{feedback.texto}</p>}
    {erro && <p role="alert" className="m-4 rounded-xl bg-[#fff5ed] p-3 text-sm text-[#ad5847]">{erro}</p>}
    <ul className="divide-y divide-[#f0edeb]">
      {resultado.itens.map((item) => <li key={item.tipo + item.id} className="flex flex-wrap items-center justify-between gap-4 p-4 sm:px-5">
        <div className="min-w-0"><p className="break-words text-sm font-semibold text-[#57534e]">{item.nome}</p><p className="mt-1 text-xs text-[#918b87]">Parcela {item.numero} · {item.tipo === "receive" ? "Recebida" : "Paga"} em {new Date(item.data_pagamento + "T12:00:00").toLocaleDateString("pt-BR")}</p></div>
        <div className="flex shrink-0 items-center gap-4"><strong className="text-sm tabular-nums text-[#57534e]">{dinheiro.format(Number(item.valor))}</strong><button type="button" disabled={Boolean(busy)} onClick={() => onUndo(item)} className="rounded-lg border border-[#ded8d4] px-3 py-2 text-xs font-semibold text-[#9b6d64] disabled:opacity-40">{busy === item.tipo + ":" + item.id ? "Desfazendo..." : "Desfazer baixa"}</button></div>
      </li>)}
    </ul>
    {!lista.carregando && !filtrados.length && !erro && <p className="p-8 text-center text-sm text-[#918b87]">{items.length ? "Nenhuma baixa encontrada para estes filtros." : "Nenhuma baixa registrada."}</p>}
    <ListPagination pagination={resultado} total={lista.total} label="baixas" />
    </ListLoading>
    </>}
  </section>;
}
