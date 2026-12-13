"use client";
import { ListLoading } from "@/components/ui/list-loading";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { MoneyInput } from "@/components/ui/money-input";
import { converterMoedaParaNumero } from "@/lib/money";
import { useConfirmation } from "@/components/ui/confirmation-provider";
import { createClient } from "@/lib/supabase/client";
import { dataVendaHoje, vencimentoMesSeguinte } from "@/lib/sale-dates";
import { useRemoteRecords } from "@/hooks/use-remote-records";
import { ListPagination } from "@/components/ui/list-pagination";
import { Icon } from "@/components/ui/icon";

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const situacoes = {
  pendente: { texto: "Pendente", classe: "bg-[#fff3df] text-[#ae751a]" },
  parcial: { texto: "Parcialmente paga", classe: "bg-[#eef2ff] text-[#6366a0]" },
  quitada: { texto: "Quitada", classe: "bg-[#eaf5ee] text-[#4f8c6d]" },
};

export function ExpenseManager() {
  const router = useRouter();
  const confirmAction = useConfirmation();
  const [open, setOpen] = useState(false);
  const [dataSaida, setDataSaida] = useState(dataVendaHoje);
  const [primeiroVencimento, setPrimeiroVencimento] = useState(() => vencimentoMesSeguinte(dataSaida));
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [versao, setVersao] = useState(0);
  const [busca, setBusca] = useState("");
  const [dataInicio, setDataInicio] = useState("");
  const [dataFim, setDataFim] = useState("");
  const periodoInvalido = dataInicio && dataFim && dataInicio > dataFim;
  const despesas = useRemoteRecords("saidas", { busca, data_inicio: dataInicio, data_fim: dataFim }, versao);
  const saidas = periodoInvalido ? [] : despesas.dados;
  const temFiltros = Boolean(busca || dataInicio || dataFim);
  async function registerExpense(form) {
    if (saving) return;
    setSaving(true);
    setMessage("");
    const data = Object.fromEntries(new FormData(form));
    if (converterMoedaParaNumero(data.valor_total) <= 0) { setSaving(false); return setMessage("Informe um valor total maior que zero."); }
    const { error } = await createClient().rpc("registrar_saida", {
      p_descricao: data.descricao,
      p_categoria: data.categoria,
      p_valor_total: converterMoedaParaNumero(data.valor_total),
      p_quantidade_parcelas: Number(data.quantidade_parcelas),
      p_data_saida: data.data_saida,
      p_primeiro_vencimento: data.primeiro_vencimento,
      p_observacao: data.observacao || null,
    });
    setSaving(false);
    if (error)
      return setMessage(error.message || "Não foi possível lançar a nota.");
    setOpen(false);
    setVersao(v => v + 1);
    setFeedback("Nota lançada com sucesso.");
    router.refresh();
  }
  async function excluirSaida(id) {
    if (
      !await confirmAction(
        "Excluir esta nota e todas as parcelas relacionadas, inclusive as já pagas?",
      )
    )
      return;
    setMessage("");
    setFeedback("");
    const { error } = await createClient().rpc("excluir_saida", {
      p_saida_id: id,
    });
    if (error) return setMessage(error.message);
    setVersao(v => v + 1);
    setFeedback("Nota excluída com sucesso.");
    router.refresh();
  }
  return (
    <div className="mx-auto max-w-7xl">
      <header className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 text-sm font-medium text-[#9b6d64]">Despesas</p>
          <h1 className="text-3xl font-semibold tracking-tight text-[#292524] sm:text-4xl">Lançamento de notas</h1>
          <p className="mt-2 text-sm text-[#78716c]">Lance as notas de despesas e compras da loja. Registre os pagamentos na tela Financeiro.</p>
        </div>
        <button type="button" onClick={() => {
          const hoje = dataVendaHoje();
          setDataSaida(hoje);
          setPrimeiroVencimento(vencimentoMesSeguinte(hoje));
          setMessage("");
          setFeedback("");
          setOpen(true);
        }} className="inline-flex items-center gap-2 self-start rounded-xl bg-[#9b6d64] px-4 py-3 text-sm font-semibold text-white shadow-sm sm:self-auto">
          <Icon name="plus" size={18} />Nova nota
        </button>
      </header>
      {message && !open && <p role="alert" className="mb-5 rounded-xl bg-[#fff5ed] p-3 text-sm text-[#9a5b3e]">{message}</p>}
      {feedback && <p role="status" className="mb-5 rounded-xl bg-[#eaf5ee] p-3 text-sm text-[#4f8c6d]">{feedback}</p>}
      <section className="mt-7 rounded-2xl border border-[#ebe8e5] bg-white">
        <div className="border-b border-[#f0edeb] p-5">
          <h2 className="font-semibold text-[#292524]">Notas lançadas</h2>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_180px_180px_auto]">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-[#57534e]">Descrição ou valor</span>
              <input type="search" value={busca} onChange={event => setBusca(event.target.value)} placeholder="Ex.: embalagens ou 150,00" className="w-full rounded-xl border border-[#e4dfdb] bg-[#faf9f8] px-3 py-2.5 text-sm outline-none focus:border-[#9b6d64]" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-[#57534e]">Data inicial</span>
              <input type="date" value={dataInicio} max={dataFim || undefined} onChange={event => setDataInicio(event.target.value)} className="w-full rounded-xl border border-[#e4dfdb] bg-[#faf9f8] px-3 py-2.5 text-sm outline-none focus:border-[#9b6d64]" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-[#57534e]">Data final</span>
              <input type="date" value={dataFim} min={dataInicio || undefined} onChange={event => setDataFim(event.target.value)} className="w-full rounded-xl border border-[#e4dfdb] bg-[#faf9f8] px-3 py-2.5 text-sm outline-none focus:border-[#9b6d64]" />
            </label>
            {temFiltros && <button type="button" onClick={() => { setBusca(""); setDataInicio(""); setDataFim(""); }} className="self-end rounded-xl border border-[#ded8d4] px-4 py-2.5 text-sm font-semibold text-[#9b6d64]">Limpar filtros</button>}
          </div>
          <p className="mt-2 text-xs text-[#918b87]">O período considera a data do lançamento, incluindo as datas inicial e final.</p>
          {periodoInvalido && <p role="alert" className="mt-2 text-sm text-[#ad5847]">A data final deve ser igual ou posterior à data inicial.</p>}

          {despesas.erro && <p role="alert" className="mt-2 text-sm text-[#ad5847]">{despesas.erro}</p>}
        </div>
        <ListLoading loading={despesas.carregando && !periodoInvalido} label="Carregando notas...">
        <table className="responsive-table w-full table-fixed text-sm">
          <thead className="bg-[#fcfbfa] text-left text-xs uppercase text-[#918b87]">
            <tr>
              <th className="p-4">Descrição</th>
              <th className="p-4">Categoria</th>
              <th className="p-4">Data</th>
              <th className="p-4">Valor</th>
              <th className="p-4">Parcelas</th>
              <th className="p-4">Situação</th>
              <th className="p-4"></th>
            </tr>
          </thead>
          <tbody ref={despesas.pagination.rowsRef}>
            {saidas.map((saida) => (
              <tr data-page-row key={saida.id} className="border-t border-[#f0edeb]">
                <td data-label="Descrição" className="p-4 font-semibold">{saida.descricao}</td>
                <td data-label="Categoria" className="p-4 capitalize">
                  {saida.categoria.replaceAll("_", " ")}
                </td>
                <td data-label="Data" className="p-4">
                  {new Date(`${saida.data_saida}T12:00:00`).toLocaleDateString(
                    "pt-BR",
                  )}
                </td>
                <td data-label="Valor" className="p-4">
                  {money.format(Number(saida.valor_total))}
                </td>
                <td data-label="Parcelas" className="p-4">{saida.quantidade_parcelas}x</td>
                <td data-label="Situação" className="p-4">
                  <span title={`Pago: ${money.format(saida.valorPago || 0)} · Saldo em aberto: ${money.format(saida.saldoPendente || 0)}`} className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${situacoes[saida.situacao || "pendente"].classe}`}>
                    {situacoes[saida.situacao || "pendente"].texto}
                  </span>
                  {saida.saldoPendente > 0 && <p className="mt-1 text-xs text-[#918b87]">Saldo: {money.format(saida.saldoPendente)}</p>}
                </td>
                <td data-label="Ações" className="p-4 text-right">
                  <button
                    onClick={() => excluirSaida(saida.id)}
                    className="text-xs font-semibold text-[#9b6d64]"
                  >
                    Excluir
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <ListPagination pagination={despesas.pagination} total={periodoInvalido ? 0 : despesas.total} label="notas" />
        {!despesas.carregando && !despesas.erro && !saidas.length && (
          <p className="p-8 text-center text-sm text-[#918b87]">
            {periodoInvalido ? "Ajuste o período para consultar as notas." : temFiltros ? "Nenhuma nota encontrada para estes filtros." : "Nenhuma nota lançada."}
          </p>
        )}
        </ListLoading>
      </section>
      {open && (
        <div className="app-modal-overlay bg-[#292524]/35">
          <div role="dialog" aria-modal="true" aria-labelledby="expense-title" className="app-modal-panel w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="app-modal-heading flex justify-between">
              <div>
                <h2 id="expense-title" className="text-xl font-semibold text-[#292524]">
                  Nova nota
                </h2>
                <p className="mt-1 text-sm text-[#78716c]">
                  Lance uma nota de despesa ou compra parcelada.
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar nova nota"
                disabled={saving}
                onClick={() => setOpen(false)}
                className="text-xl text-[#9a9591]"
              >
                ×
              </button>
            </div>
            {message && (
              <p className="mt-4 rounded-xl bg-[#fff5ed] p-3 text-sm text-[#9a5b3e]">
                {message}
              </p>
            )}
            <form
              onSubmit={(event) => {
                event.preventDefault();
                registerExpense(event.currentTarget);
              }}
              className="mt-6 space-y-4"
            >
              <Field
                name="descricao"
                label="Descrição"
                required
                placeholder="Ex.: Compra de embalagens"
              />
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-[#57534e]">
                  Categoria
                </span>
                <select
                  name="categoria"
                  required
                  className="w-full rounded-xl border border-[#ded8d4] px-3 py-2.5 text-sm"
                >
                  <option value="compra_mercadoria">
                    Compra de mercadoria
                  </option>
                  <option value="embalagem">Embalagem</option>
                  <option value="frete">Frete</option>
                  <option value="taxa">Taxa</option>
                  <option value="marketing">Marketing</option>
                  <option value="outros">Outros</option>
                </select>
              </label>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field
                  name="valor_total"
                  label="Valor total"
                  monetario
                  required
                />
                <Field
                  name="quantidade_parcelas"
                  label="Parcelas"
                  type="number"
                  min="1"
                  defaultValue="1"
                  required
                />
                <Field
                  name="data_saida"
                  label="Data"
                  type="date"
                  value={dataSaida}
                  onChange={(event) => { setDataSaida(event.target.value); setPrimeiroVencimento(vencimentoMesSeguinte(event.target.value)); }}
                  required
                />
                <Field
                  name="primeiro_vencimento"
                  label="Primeiro vencimento"
                  type="date"
                  value={primeiroVencimento}
                  onChange={(event) => setPrimeiroVencimento(event.target.value)}
                  required
                />
              </div>
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-[#57534e]">
                  Observação
                </span>
                <textarea
                  name="observacao"
                  rows="2"
                  className="w-full rounded-xl border border-[#ded8d4] p-3 text-sm"
                />
              </label>
              <div className="app-modal-actions">
                <button
                disabled={saving}
                className="w-full rounded-xl bg-[#9b6d64] py-3 text-sm font-semibold text-white disabled:opacity-50"
              >
                {saving ? "Lançando..." : "Lançar nota"}
              </button>
                </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({ label, monetario, ...props }) {
  const Input = monetario ? MoneyInput : "input";
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-[#57534e]">
        {label}
      </span>
      <Input
        {...props}
        className="w-full rounded-xl border border-[#ded8d4] px-3 py-2.5 text-sm"
      />
    </label>
  );
}
