export default function Loading() {
  return <div role="status" aria-live="polite" className="mx-auto max-w-7xl animate-pulse"><div className="mb-8 h-9 w-48 rounded-xl bg-[#ebe8e5]" /><div className="rounded-2xl border border-[#ebe8e5] bg-white p-6"><p className="mb-5 text-sm text-[#918b87]">Carregando tela...</p>{[1,2,3].map((item)=><div key={item} className="mb-4 h-14 rounded-xl bg-[#f5f3f1]" />)}</div></div>;
}
