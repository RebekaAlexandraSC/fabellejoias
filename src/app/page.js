import Link from "next/link";
import { DashboardCard } from "@/components/dashboard/dashboard-card";
import { ComparisonChart } from "@/components/dashboard/comparison-chart";
import { Icon } from "@/components/ui/icon";
import { SeletorMes } from "@/components/reports/month-selector";
import { obterResumoGestao } from "@/lib/management-summary";
import { obterAnalisesPainel } from "@/lib/dashboard-insights";
import { dataVendaHoje } from "@/lib/sale-dates";
import { createClient } from "@/lib/supabase/server";

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const categorias = { compra_mercadoria: "Compra de mercadoria", embalagem: "Embalagens", frete: "Frete", taxa: "Taxas", marketing: "Marketing", outros: "Outros" };
const monthLabel = mes => new Intl.DateTimeFormat("pt-BR", { month: "short", year: "2-digit", timeZone: "UTC" }).format(new Date(mes + "-01T12:00:00Z"));

export default async function Home({ searchParams }) {
  const params = await searchParams;
  const mes = /^\d{4}-(0[1-9]|1[0-2])$/.test(params?.mes || "") ? params.mes : dataVendaHoje().slice(0, 7);
  const supabase = await createClient();
  const [resumo, analises] = await Promise.all([obterResumoGestao(supabase, mes), obterAnalisesPainel(supabase, mes)]);
  const saldoCaixa = Number(resumo.received) - Number(resumo.paid);
  const anteriores = Number(analises.historico.at(-2)?.vendas || 0);
  const variacao = anteriores > 0 ? ((Number(resumo.salesThisMonth) / anteriores - 1) * 100) : null;
  const estoque = analises.estoque;
  const totalNotas = analises.categorias.reduce((total, item) => total + Number(item.valor), 0);
  const historico = analises.historico.map(item => ({ label: monthLabel(item.mes), shortLabel: monthLabel(item.mes).replace(/\.?\s+de\s+/, "/"), first: Number(item.vendas), second: Number(item.despesas) }));
  const diario = analises.dias.map(item => ({ label: item.data.split("-").reverse().join("/"), shortLabel: item.data.slice(-2), first: Number(item.recebido), second: Number(item.pago) }));
  const mesAtual = mes === dataVendaHoje().slice(0, 7);

  return <div className="mx-auto max-w-7xl">
    <header className="mb-7 flex flex-col gap-5 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
      <div>
        <p className="mb-2 text-sm font-medium text-[#9b6d64]">Visão geral</p>
        <h1 className="text-3xl font-semibold tracking-tight text-[#292524] sm:text-4xl">Sua loja em números</h1>
        <p className="mt-2 text-sm text-[#78716c]">Vendas, dinheiro em movimento e o potencial das peças disponíveis.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div><p className="mb-1.5 text-xs text-[#78716c]">Mês dos indicadores</p><SeletorMes mes={mes} destino="/" compacto /></div>
        <Link href="/vendas" className="inline-flex min-h-11 items-center gap-2 self-end rounded-xl bg-[#9b6d64] px-4 py-3 text-sm font-semibold text-white"><Icon name="shoppingBag" size={18} />Vendas</Link>
      </div>
    </header>

    <section aria-label="Indicadores do mês selecionado" className="dashboard-summary grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      <DashboardCard title="Vendas do mês" value={money.format(resumo.salesThisMonth)} detail={`${resumo.salesCount} vendas · ${variacao == null ? "Sem base de comparação no mês anterior" : `${variacao >= 0 ? "+" : ""}${variacao.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% em relação ao mês anterior${mesAtual ? " (mês em andamento)" : ""}`}`} icon="shoppingBag" tone="rose" />
      <DashboardCard title="Recebido no mês" value={money.format(resumo.received)} detail={`${resumo.receivedCount || 0} baixas de recebimento, incluindo pagamentos parciais`} icon="wallet" tone="emerald" />
      <DashboardCard title="Pago no mês" value={money.format(resumo.paid)} detail={`${resumo.paidCount || 0} baixas de pagamento`} icon="receipt" tone="violet" />
      <DashboardCard title="Saldo de movimentações" value={money.format(saldoCaixa)} detail="Recebido menos pago no mês. Não representa lucro nem saldo bancário." icon="chart" tone={saldoCaixa >= 0 ? "emerald" : "amber"} />
    </section>

    <section aria-label="Estoque disponível hoje" className="mt-6 grid gap-5 rounded-2xl border border-[#e5d5ce] bg-[#faf3ef] p-5 sm:p-6 xl:grid-cols-[1.35fr_1fr]">
      <div>
        <p className="text-sm font-medium text-[#8f625a]">Valor estimado de venda do estoque disponível</p>
        <p className="mt-2 break-words text-3xl font-semibold tracking-tight text-[#593f38] sm:text-4xl">{money.format(estoque.estimado)}</p>
        <p className="mt-3 max-w-xl text-xs leading-5 text-[#8a756c]">Quantidade disponível × maior preço de venda cadastrado para cada produto. Estimativa antes de descontos, referente ao estoque de hoje.</p>
        {estoque.semPreco > 0 && <p className="mt-2 text-sm font-medium text-[#ad7136]">{estoque.semPreco} peças sem preço de venda não entram nesta estimativa.</p>}
      </div>
      <div className="grid grid-cols-2 gap-4 self-center">
        <Metric title="Peças disponíveis" value={Number(estoque.quantidade).toLocaleString("pt-BR")} detail={`${estoque.referencias} referências com estoque`} />
        <Metric title="Custo do estoque" value={money.format(estoque.custo)} detail="Custo dos lotes ainda disponíveis" />
        <Link href="/estoque" className="col-span-2 inline-flex items-center gap-2 text-sm font-semibold text-[#9b6d64]">Consultar estoque <span aria-hidden="true">→</span></Link>
      </div>
    </section>

    <div className="mt-6 grid gap-6 xl:grid-cols-2">
      <ComparisonChart key={`historico-${mes}`} title="Vendas e despesas em 6 meses" description="Vendas realizadas e notas de despesas lançadas, até o mês selecionado." data={historico} first={{ label: "Vendas", color: "#9b6d64" }} second={{ label: "Despesas lançadas", color: "#c18a42" }} />
      <ComparisonChart key={`caixa-${mes}`} title="Entradas e saídas ao longo do mês" description="Valores efetivamente recebidos e pagos em cada dia, conforme as baixas." data={diario} first={{ label: "Recebido", color: "#4f8c6d" }} second={{ label: "Pago", color: "#8372a4" }} lines />
    </div>

    <section className="mt-6 grid gap-6 xl:grid-cols-2">
      <div className="rounded-2xl border border-[#ebe8e5] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold text-[#292524]">Onde foram lançados os gastos</h2><p className="mt-1 text-sm text-[#78716c]">Notas do mês por categoria, independentemente do pagamento.</p></div><strong className="text-sm text-[#9b6d64]">{money.format(totalNotas)}</strong></div>
        <div className="mt-5 space-y-4">
          {analises.categorias.length ? analises.categorias.map(item => <div key={item.categoria}>
            <div className="mb-2 flex flex-wrap justify-between gap-2 text-sm"><span className="text-[#78716c]">{categorias[item.categoria] || item.categoria}</span><span className="font-medium tabular-nums text-[#57534e]">{money.format(item.valor)} <span className="text-xs text-[#a8a29e]">({totalNotas ? Math.round(Number(item.valor) / totalNotas * 100) : 0}%)</span></span></div>
            <div className="h-2 overflow-hidden rounded-full bg-[#f5eeea]"><div className="h-full rounded-full bg-[#b38a7e]" style={{ width: `${totalNotas ? Number(item.valor) / totalNotas * 100 : 0}%` }} /></div>
          </div>) : <Empty text="Nenhuma nota lançada neste mês." />}
        </div>
        <Link href="/saidas" className="mt-5 inline-block text-sm font-semibold text-[#9b6d64]">Ver lançamento de notas →</Link>
      </div>
      <div className="rounded-2xl border border-[#ebe8e5] bg-white p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-[#292524]">Acompanhar agora</h2><p className="mt-1 text-sm text-[#78716c]">Pendências atuais de todos os meses.</p>
        <div className="mt-5 grid grid-cols-2 gap-4">
          <Metric title="Total a receber" value={money.format(resumo.receivable)} detail={`${resumo.receivableClients || 0} clientes com débito`} />
          <Metric title="Total a pagar" value={money.format(resumo.payable)} detail={`${resumo.payableCount || 0} parcelas em aberto`} />
        </div>
        <div className="mt-5 space-y-3">
          <Notice icon="calendar" text={`${resumo.overdueCount || 0} parcelas vencidas entre recebimentos e pagamentos`} alert={resumo.overdueCount > 0} href="/financeiro" />
          <Notice icon="box" text={`${resumo.lowStockCount || 0} referências no limite mínimo de estoque ou abaixo dele`} alert={resumo.lowStockCount > 0} href="/produtos" />
        </div>
        <Link href={`/financeiro?mes=${mes}`} className="mt-5 inline-block text-sm font-semibold text-[#9b6d64]">Acompanhar no Financeiro →</Link>
      </div>
    </section>

    <section className="mt-6 rounded-2xl border border-[#ebe8e5] bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold text-[#292524]">Últimas vendas do mês</h2><p className="mt-1 text-sm text-[#78716c]">Ticket médio: {money.format(resumo.salesCount ? Number(resumo.salesThisMonth) / Number(resumo.salesCount) : 0)}</p></div><Link href="/vendas" className="text-sm font-semibold text-[#9b6d64]">Ver vendas →</Link></div>
      <div className="mt-4 divide-y divide-[#f0edeb]">
        {resumo.recentSales?.length ? resumo.recentSales.map(sale => <div key={sale.id} className="flex items-center justify-between gap-3 py-4"><div className="min-w-0"><p className="truncate text-sm font-semibold text-[#57534e]">{sale.clientes?.nome || "Cliente"}</p><p className="mt-1 text-xs text-[#918b87]">{sale.data_venda.split("-").reverse().join("/")}</p></div><strong className="shrink-0 text-sm tabular-nums text-[#57534e]">{money.format(sale.valor_total)}</strong></div>) : <Empty text="Nenhuma venda registrada neste mês." />}
      </div>
    </section>
  </div>;
}

function Metric({ title, value, detail }) {
  return <div className="min-w-0"><p className="text-xs text-[#8a8581]">{title}</p><p className="mt-2 break-words text-xl font-semibold tabular-nums text-[#57534e]">{value}</p><p className="mt-1 text-xs leading-5 text-[#918b87]">{detail}</p></div>;
}
function Notice({ icon, text, alert, href }) {
  return <Link href={href} className={`flex items-center gap-3 rounded-xl p-3.5 text-sm ${alert ? "bg-[#fff8ed] text-[#a67331]" : "bg-[#faf9f8] text-[#918b87]"}`}><span className="shrink-0"><Icon name={icon} size={18} /></span><span>{text}</span></Link>;
}
function Empty({ text }) { return <p className="py-8 text-center text-sm text-[#918b87]">{text}</p>; }
