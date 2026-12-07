import PublicHome from "../../../components/public/PublicHome";
import { notFound } from "next/navigation";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[1-9]\d*$/.test(id)) notFound();
  return <PublicHome page="notice-detail" noticeId={id} />;
}
