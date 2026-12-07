import NoticeAttachmentPreview from "../../../../components/public/NoticeAttachmentPreview";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <NoticeAttachmentPreview id={id} />;
}
