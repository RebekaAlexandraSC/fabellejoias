"use client";
import { ListLoading } from "@/components/ui/list-loading";
import { MoneyInput } from "@/components/ui/money-input";
import { converterMoedaParaNumero } from "@/lib/money";
import { useConfirmation } from "@/components/ui/confirmation-provider";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { dataVendaHoje } from "@/lib/sale-dates";
import { reabrirParcela } from "@/lib/undo-payment";
import { useRemoteRecords } from "@/hooks/use-remote-records";
import { ListPagination } from "@/components/ui/list-pagination";
import { PaymentHistory } from "@/components/finance/payment-history";
import { Icon } from "@/components/ui/icon";
import { SeletorMes } from "@/components/reports/month-selector";

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function FinanceManager({ indicadores = {}, mes = dataVendaHoje().slice(0, 7) }) {
  const [tipo, setTipo] = useState("receive");
  return (
    <div className="mx-auto max-w-7xl">
      <header className="mb-6">
        <p className="mb-2 text-sm font-medium text-[#9b6d64]">Financeiro</p>
        <h1 className="text-3xl font-semibold tracking-tight text-[#292524] sm:text-4xl">Baixas</h1>
        <p className="mt-2 text-sm text-[#78716c]">Registre recebimentos e pagamentos e acompanhe as baixas.</p>
      </header>
      <div role="group" aria-label="Tipo de movimentação" className="mb-6 grid w-full grid-cols-2 gap-2 rounded-2xl border border-[#ebe8e5] bg-white p-1.5 sm:max-w-md">
        {[["receive", "Entradas", "wallet"], ["pay", "Saídas", "receipt"]].map(([value, label, icon]) => (
          <button key={value} type="button" aria-pressed={tipo === value} onClick={() => setTipo(value)} className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition ${tipo === value ? "bg-[#9b6d64] text-white shadow-sm" : "text-[#78716c] hover:bg-[#faf6f4]"}`}>
            <Icon name={icon} size={18} />{label}
          </button>
        ))}
      </div>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <span className="text-sm font-medium text-[#57534e]">Mês dos indicadores</span>
        <SeletorMes mes={mes} destino="/financeiro" compacto />
      </div>
      <FinanceView key={tipo} tipo={tipo} indicadores={indicadores} mes={mes} />
    </div>
  );
}

function FinanceView({ tipo, indicadores, mes }) {
  const router = useRouter();
  const confirmAction = useConfirmation();
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [desfazendoBaixa, setDesfazendoBaixa] = useState("");
  const [feedbackBaixa, setFeedbackBaixa] = useState(null);
  const [parcelaParaQuitar, setParcelaParaQuitar] = useState(null);
  const [versao, setVersao] = useState(0);
  const entrada = tipo === "receive";
  const lista = useRemoteRecords(entrada ? "receber" : "pagar", {}, versao, 77, 10);
  function atualizarFinanceiro() { setVersao(v => v + 1); }
  async function quitarParcela(form) {
    if (saving) return;
    setMessage("");
    const dados = Object.fromEntries(new FormData(form));
    const valorPago = converterMoedaParaNumero(dados.valor_pago);

    if (!parcelaParaQuitar || valorPago <= 0) {
      return setMessage("Informe um valor válido para a quitação.");
    }

    setSaving(true);
    const supabase = createClient();
    const { error } = parcelaParaQuitar.tipo === "receive"
      ? await supabase.rpc("receber_debito_cliente", {
          p_cliente_id: parcelaParaQuitar.cliente_id,
          p_data_pagamento: dados.data_pagamento,
          p_forma_pagamento: "pix",
          p_valor_pago: valorPago,
        })
      : await supabase.rpc("quitar_parcela", {
          p_parcela_id: parcelaParaQuitar.id,
          p_data_pagamento: dados.data_pagamento,
          p_forma_pagamento: "pix",
          p_valor_pago: valorPago,
        });
    setSaving(false);
    if (error) {
      setMessage(["PGRST202", "42883"].includes(error.code) ? "Aplique a migração de débito por cliente no Supabase antes de registrar este recebimento." : error.code === "P0001" ? error.message : "Não foi possível confirmar o pagamento. Confira o histórico antes de tentar novamente.");
    } else {
      setParcelaParaQuitar(null);
      atualizarFinanceiro();
      router.refresh();
    }
  }
  async function desfazerBaixa(parcela) {
    if (desfazendoBaixa) return;
    setFeedbackBaixa(null);
    const confirmado = await confirmAction(
      "Desfazer a baixa de " + money.format(Number(parcela.valor)) + " de " + parcela.nome + "? Este valor voltará a ficar pendente, mantendo o vencimento e os valores atuais das demais parcelas.",
      { title: "Desfazer baixa", confirmLabel: "Sim, desfazer baixa" },
    );
    if (!confirmado) return;
    setDesfazendoBaixa(parcela.tipo + ":" + parcela.id);
    setMessage("");
    try {
      await reabrirParcela(createClient(), parcela);
      setFeedbackBaixa({ erro: false, texto: "Baixa desfeita. A parcela de " + money.format(Number(parcela.valor)) + " de " + parcela.nome + " voltou para " + (parcela.tipo === "receive" ? "A receber" : "A pagar") + "." });
      atualizarFinanceiro();
      router.refresh();
    } catch (error) { setFeedbackBaixa({ erro: true, texto: error.message || "Não foi possível desfazer a baixa. Verifique sua conexão e tente novamente." }); }
    finally { setDesfazendoBaixa(""); }
  }
  function abrirQuitacao(parcela) {
    setMessage("");
    setParcelaParaQuitar(parcela);
  }
  return (
    <>
      {message && !parcelaParaQuitar && <p role="alert" className="mb-5 rounded-xl bg-[#fff5ed] p-3 text-sm text-[#9a5b3e]">{message}</p>}
      <section className="finance-summary grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 [&>article:last-child]:col-span-2 xl:[&>article:last-child]:col-span-1">
        <Summary title={entrada ? "A receber no mês" : "A pagar no mês"}
          value={money.format(Number((entrada ? indicadores.receivableDueThisMonth : indicadores.payableDueThisMonth) || 0))}
          detail={`${(entrada ? indicadores.receivableDueCount : indicadores.payableDueCount) || 0} parcelas em aberto ${mes === dataVendaHoje().slice(0, 7) ? "de hoje até o fim do mês" : "com vencimento no mês selecionado"}`}
          icon="calendar" tone={entrada ? "rose" : "violet"} />
        <Summary title={entrada ? "Recebido no mês" : "Pago no mês"}
          value={money.format(Number((entrada ? indicadores.received : indicadores.paid) || 0))}
          detail={`${(entrada ? indicadores.receivedCount : indicadores.paidCount) || 0} ${entrada ? "recebimentos" : "pagamentos"} no mês`}
          icon={entrada ? "wallet" : "receipt"} tone={entrada ? "emerald" : "amber"} />
        <Summary title={entrada ? "Total a receber" : "Total a pagar"}
          value={money.format(Number((entrada ? indicadores.receivable : indicadores.payable) || 0))}
          detail={entrada ? `${indicadores.receivableClients || 0} clientes com débitos · todos os meses` : `${indicadores.payableCount || 0} parcelas pendentes · todos os meses`}
          icon={entrada ? "wallet" : "receipt"} tone={entrada ? "rose" : "violet"} />
      </section>
      <div className="mt-7">
        <InstallmentList title={entrada ? "A receber" : "A pagar"} items={lista.dados} lista={lista} type={tipo} onPay={abrirQuitacao} />
      </div>
      <PaymentHistory tipoFixo={tipo} versao={versao} onUndo={desfazerBaixa} busy={desfazendoBaixa} feedback={feedbackBaixa} />
      {parcelaParaQuitar && (
        <div className="app-modal-overlay bg-[#292524]/35">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              quitarParcela(event.currentTarget);
            }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="settlement-title"
            className="app-modal-panel w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="app-modal-heading flex items-start justify-between gap-4">
              <div>
                <h2 id="settlement-title" className="text-xl font-semibold text-[#292524]">
                  {parcelaParaQuitar.tipo === "receive"
                    ? "Registrar recebimento"
                    : "Registrar pagamento"}
                </h2>
                <p className="mt-1 text-sm text-[#78716c]">
                  {parcelaParaQuitar.nome || "Parcela"} · vencimento em{" "}
                  {formatarData(parcelaParaQuitar.data_vencimento)}
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar baixa"
                disabled={saving}
                onClick={() => setParcelaParaQuitar(null)}
                className="text-xl text-[#9a9591]"
              >
                ×
              </button>
            </div>
            <p className="mt-5 rounded-xl bg-[#faf6f4] p-3 text-sm text-[#675e59]">
              {parcelaParaQuitar.tipo === "receive" ? "Débito total da cliente: " : "Valor atual da parcela: "}
              {money.format(Number(parcelaParaQuitar.valor))}
            </p>
            {message && (
              <p className="mt-4 rounded-xl bg-[#fff5ed] p-3 text-sm text-[#9a5b3e]">
                {message}
              </p>
            )}
            <Field name="data_pagamento" label="Data do pagamento" type="date" defaultValue={dataVendaHoje()} required />
            <Field
              name="valor_pago"
              label={entrada ? "Valor recebido" : "Valor pago"}
              monetario
              defaultValue={parcelaParaQuitar.valor}
              required
            />
            <p className="mt-3 text-xs leading-5 text-[#78716c]">
              {parcelaParaQuitar.tipo === "receive" ? "O valor recebido será abatido do débito total. O restante vencerá no mesmo dia do mês seguinte à data do pagamento; se o dia não existir, será usado o último dia do mês." : "Se o valor for menor, o saldo será redistribuído entre as próximas parcelas. Se for maior, ele abaterá as próximas parcelas pendentes."}
            </p>
            <div className="app-modal-actions">
              <button
              disabled={saving}
              className="mt-5 w-full rounded-xl bg-[#9b6d64] py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              {saving ? "Salvando..." : "Confirmar quitação"}
            </button>
              </div>
          </form>
        </div>
      )}
    </>
  );
}
function Summary({ title, value, detail, icon, tone }) {
  const colors = {
    rose: "bg-[#f8ece9] text-[#9b6d64]",
    violet: "bg-[#f0edfa] text-[#7566a0]",
    emerald: "bg-[#e8f5ee] text-[#4f9673]",
    amber: "bg-[#fff5df] text-[#c58b2c]",
  };
  return (
    <article className="flex items-start justify-between rounded-2xl border border-[#ebe8e5] bg-white p-5">
      <div>
        <p className="text-sm font-medium text-[#78716c]">{title}</p>
        <p className="mt-2 text-2xl font-semibold text-[#292524]">{value}</p>
        <p className="mt-2 text-xs text-[#9a9591]">{detail}</p>
      </div>
      <span
        className={`grid size-10 place-items-center rounded-xl ${colors[tone]}`}
      >
        <Icon name={icon} size={20} />
      </span>
    </article>
  );
}
function InstallmentList({ title, items, type, onPay, lista }) {
  return (
    <section className="rounded-2xl border border-[#ebe8e5] bg-white">
      <div className="border-b border-[#f0edeb] p-5">
        <h2 className="font-semibold text-[#292524]">{title}</h2>
      </div>
      <ListLoading loading={lista.carregando}>
      {lista.erro && <p role="alert" className="p-3 text-sm text-[#ad5847]">{lista.erro}</p>}
      {items.length ? (
        <div className="divide-y divide-[#f0edeb]">
          {items.map((item) => {
            const overdue = item.data_vencimento < dataVendaHoje();
            const cliente = item.vendas?.clientes;
            const name =
              type === "receive" ? cliente?.nome : item.saidas?.descricao;
            const linkCobranca =
              type === "receive" ? criarLinkCobranca(item, cliente) : null;
            return (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div className="min-w-0 flex-1 basis-40">
                  <p className="truncate text-sm font-semibold text-[#4c4743]">
                    {name || "Lançamento"}
                  </p>
                  <p
                    className={`mt-0.5 text-xs ${overdue ? "text-[#c0773e]" : "text-[#918b87]"}`}
                  >
                    {overdue ? "Vencida em " : "Vence em "}
                    {new Date(
                      `${item.data_vencimento}T12:00:00`,
                    ).toLocaleDateString("pt-BR")}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold text-[#44403c]">
                    {money.format(Number(item.valor))}
                  </p>
                  <button
                    onClick={() => onPay({ ...item, tipo: type, nome: name })}
                    className="mt-1 text-xs font-semibold text-[#9b6d64]"
                  >
                    {type === "receive" ? "Registrar recebimento" : "Marcar como paga"}
                  </button>
                  {type === "receive" &&
                    (linkCobranca ? (
                      <a
                        href={linkCobranca}
                        target="_blank"
                        rel="noreferrer"
                        className="ml-3 text-xs font-semibold text-[#4f8c6d]"
                      >
                        Cobrar
                      </a>
                    ) : (
                      <span
                        title="Cadastre o telefone da cliente para enviar a cobrança."
                        className="ml-3 cursor-not-allowed text-xs font-semibold text-[#b5afa9]"
                      >
                        Cobrar
                      </span>
                    ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : !lista.carregando && !lista.erro && (
        <div className="p-10 text-center text-sm text-[#918b87]">
          {type === "receive" ? "Nenhuma cliente com débito pendente." : "Nenhuma parcela pendente."}
        </div>
      )}
      <ListPagination pagination={lista.pagination} total={lista.total} label={type === "receive" ? "clientes" : "parcelas"} />
      </ListLoading>
    </section>
  );
}

function criarLinkCobranca(parcela, cliente) {
  const telefone = cliente?.telefone?.replace(/\D/g, "");

  if (!telefone) return null;

  const telefoneWhatsApp = telefone.length <= 11 ? `55${telefone}` : telefone;
  const vencimento = new Date(
    `${parcela.data_vencimento}T12:00:00`,
  ).toLocaleDateString("pt-BR");
  const mensagem = `Olá, ${cliente.nome}! Tudo bem?\nPassando para lembrar que o pagamento no valor de ${money.format(Number(parcela.valor || 0))} vence em ${vencimento}. Por gentileza, programe o pagamento até essa data.\nFico à disposição. Obrigado(a)!`;

  return `https://wa.me/${telefoneWhatsApp}?text=${encodeURIComponent(mensagem)}`;
}

function formatarData(valor) {
  return new Date(`${valor}T12:00:00`).toLocaleDateString("pt-BR");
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
