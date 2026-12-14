import { redirect } from "next/navigation";

export default async function ReportsRedirect({ searchParams }) {
  const params = await searchParams;
  const mes = /^\d{4}-(0[1-9]|1[0-2])$/.test(params?.mes || "") ? params.mes : "";
  redirect(mes ? `/?mes=${mes}` : "/");
}
