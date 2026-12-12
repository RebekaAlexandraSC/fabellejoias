import { StockManager } from "@/components/stock/stock-manager";
export default async function StockPage({ searchParams }) {
  const parametros = await searchParams;
  return <StockManager buscaInicial={typeof parametros?.busca === "string" ? parametros.busca : ""} />;
}
