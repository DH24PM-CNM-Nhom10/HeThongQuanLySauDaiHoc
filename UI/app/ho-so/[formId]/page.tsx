import PublicHome from "../../../components/public/PublicHome";
export default async function Page({
  params,
}: {
  params: Promise<{ formId: string }>;
}) {
  const { formId } = await params;
  return <PublicHome page="documents" documentFormId={formId} />;
}
