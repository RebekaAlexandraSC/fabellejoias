import { obterResumoGestao } from "@/lib/management-summary";
import { dataVendaHoje } from "@/lib/sale-dates";
import { createClient } from "@/lib/supabase/server";
import { SeletorMes } from "@/components/reports/month-selector";

const money = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export default async function PaginaRelatorios({ searchParams }) {
  const parametros = await searchParams;
  const mesSelecionado = /^\d{4}-\d{2}$/.test(parametros?.mes || "")
    ? parametros.mes
    : dataVendaHoje().slice(0,7);
  const resumo=await obterResumoGestao(await createClient(),mesSelecionado,"relatorios");
  const cards=[
    ["Faturamento",resumo.salesThisMonth,"Vendas realizadas no mês"],
    ["Entradas recebidas",resumo.received,"Valores efetivamente recebidos"],
    ["Saídas pagas",resumo.paid,"Valores efetivamente pagos"],
    ["Despesas lançadas",resumo.expenses,"Compromissos criados no mês"],
  ];
  const pieces=resumo.stockQuantity;
  return (
    <div className="mx-auto max-w-7xl">
      <header className="mb-8">
        <p className="mb-2 text-sm font-medium text-[#9b6d64]">Análises</p>
        <h1 className="text-3xl font-semibold tracking-tight text-[#292524] sm:text-4xl">
          Relatórios
        </h1>
        <p className="mt-2 text-sm text-[#78716c]">
          Resumo financeiro e operacional do período selecionado.
        </p>
        <SeletorMes mes={mesSelecionado} />
      </header>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(([title, value, detail]) => (
          <article
            key={title}
            className="rounded-2xl border border-[#ebe8e5] bg-white p-5 shadow-[0_2px_12px_rgba(41,37,36,0.03)]"
          >
            <p className="text-sm font-medium text-[#78716c]">{title}</p>
            <p className="mt-3 text-2xl font-semibold tracking-tight text-[#292524]">
              {money.format(value)}
            </p>
            <p className="mt-3 text-xs text-[#9a9591]">{detail}</p>
          </article>
        ))}
      </section>
      <section className="mt-7 rounded-2xl border border-[#ebe8e5] bg-white p-6">
        <h2 className="text-lg font-semibold text-[#292524]">Estoque atual</h2>
        <p className="mt-1 text-sm text-[#78716c]">
          Você possui{" "}
          <strong className="font-semibold text-[#57534e]">
            {pieces} peças
          </strong>{" "}
          disponíveis nas referências ativas.
        </p>
        <p className="mt-5 text-sm leading-6 text-[#78716c]">
          Os indicadores financeiros diferenciam vendas e despesas lançadas do
          dinheiro que realmente entrou ou saiu, com base nas parcelas quitadas.
        </p>
      </section>
    </div>
  );
}
