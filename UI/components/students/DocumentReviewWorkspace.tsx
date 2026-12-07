"use client";

import { useEffect, useRef, useState } from "react";
import { displayFormValue } from "../../../shared/document-forms.cjs";
import { statuses } from "../../../shared/student-documents.cjs";
import { nextReviewDocument } from "../../lib/document-review";
import { useListPageScroll } from "../../lib/use-list-page-scroll";
import type { DocumentRecord } from "./StudentDocuments";
import styles from "./DocumentReviewWorkspace.module.css";

function DocumentPreview({ row }: { row: DocumentRecord }) {
  const [file, setFile] = useState<{ url: string; type: string } | null>(null);
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState(100);
  const [rotation, setRotation] = useState(0);
  const [aspectRatio, setAspectRatio] = useState(1);
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl = "";
    void fetch("/api/student-documents/" + row.id + "/file", {
      signal: controller.signal,
      credentials: "same-origin",
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok)
          throw new Error(
            response.status === 403
              ? "Bạn không có quyền xem tài liệu này."
              : "Không tải được tài liệu. Hãy tải lại hồ sơ hoặc thử lại sau.",
          );
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        if (!["application/pdf", "image/jpeg", "image/png"].includes(blob.type))
          throw new Error("Định dạng tài liệu không hỗ trợ xem trực tiếp.");
        objectUrl = URL.createObjectURL(blob);
        setFile({ url: objectUrl, type: blob.type });
      })
      .catch((reason) => {
        if (!controller.signal.aborted)
          setError(
            reason instanceof Error
              ? reason.message
              : "Không mở được tài liệu.",
          );
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [row.id]);
  return (
    <section className={styles.preview} aria-label="Xem tài liệu đính kèm">
      <div className={styles.previewToolbar}>
        <strong>{row.fileName}</strong>
        <a href={"/api/student-documents/" + row.id + "/file?download=1"}>
          Tải bản gốc
        </a>
      </div>
      {file?.type.startsWith("image/") && (
        <div className={styles.imageTools}>
          <button
            type="button"
            aria-label="Thu nhỏ ảnh"
            disabled={zoom <= 50}
            onClick={() => setZoom((value) => value - 25)}
          >
            −
          </button>
          <span aria-live="polite">{zoom}%</span>
          <button
            type="button"
            aria-label="Phóng to ảnh"
            disabled={zoom >= 300}
            onClick={() => setZoom((value) => value + 25)}
          >
            +
          </button>
          <button
            type="button"
            onClick={() => setRotation((value) => (value + 90) % 360)}
          >
            Xoay ảnh
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(100);
              setRotation(0);
            }}
          >
            Về 100%
          </button>
        </div>
      )}
      {error ? (
        <p role="alert" className={styles.previewMessage}>
          {error}
        </p>
      ) : !file ? (
        <p role="status" className={styles.previewMessage}>
          Đang mở tài liệu…
        </p>
      ) : file.type === "application/pdf" ? (
        <iframe
          src={file.url}
          title={"Tài liệu: " + row.fileName}
          className={styles.pdf}
        />
      ) : (
        <div className={styles.imageViewport}>
          <div
            style={{
              width: zoom + "%",
              minWidth: zoom + "%",
              position: "relative",
              aspectRatio: rotation % 180 ? 1 / aspectRatio : aspectRatio,
            }}
          >
            {/* Uploaded private documents use authenticated blob URLs, not image optimization. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={file.url}
              alt={row.fileName}
              onLoad={(event) =>
                setAspectRatio(
                  event.currentTarget.naturalWidth /
                    event.currentTarget.naturalHeight || 1,
                )
              }
              style={{
                position: "absolute",
                left: "50%",
                top: "50%",
                width: rotation % 180 ? aspectRatio * 100 + "%" : "100%",
                maxWidth: "none",
                transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
              }}
            />
          </div>
        </div>
      )}
    </section>
  );
}

function ReviewInformation({
  row,
  busy,
  onReview,
}: {
  row: DocumentRecord;
  busy: boolean;
  onReview: (status: string, reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  function submit(status: string) {
    if (busy) return;
    if (status !== "approved" && !reason.trim()) {
      setError("Nhập nội dung cần bổ sung hoặc lý do từ chối.");
      reasonRef.current?.focus();
      return;
    }
    setError("");
    void onReview(status, reason.trim());
  }
  return (
    <aside
      className={styles.information}
      aria-label="Thông tin và xét duyệt hồ sơ"
    >
      <h2>{row.title}</h2>
      <p>
        <strong>{row.hoTen}</strong> · {row.maHocVien}
      </p>
      <p className={styles.meta}>
        {new Date(row.createdAt).toLocaleString("vi-VN", {
          timeZone: "Asia/Ho_Chi_Minh",
        })}
        {row.formVersion ? ` · Phiên bản ${row.formVersion}` : ""}
      </p>
      <span className={styles.status} data-status={row.status}>
        {statuses[row.status] || row.status}
      </span>
      <dl className={styles.answers}>
        {row.formSnapshot ? (
          row.formSnapshot.fields
            .filter((field) => !field.hidden)
            .map((field) => (
              <div key={field.key}>
                <dt>{field.label}</dt>
                <dd>
                  {displayFormValue(field, row.formValues?.[field.key]) ||
                    "Chưa cung cấp"}
                </dd>
              </div>
            ))
        ) : (
          <>
            <div>
              <dt>Số hiệu</dt>
              <dd>{row.serial || "Chưa cung cấp"}</dd>
            </div>
            <div>
              <dt>Đơn vị cấp</dt>
              <dd>{row.issuer || "Chưa cung cấp"}</dd>
            </div>
            <div>
              <dt>Ngày cấp</dt>
              <dd>{row.issuedAt || "Chưa cung cấp"}</dd>
            </div>
          </>
        )}
      </dl>
      {row.reviewReason && (
        <p className={styles.previousReason}>
          Ý kiến xử lý: {row.reviewReason}
        </p>
      )}
      {row.reviewedBy && (
        <p className={styles.meta}>Người xử lý: {row.reviewedBy}</p>
      )}
      {row.status === "submitted" && (
        <div className={styles.reviewActions}>
          <label>
            Ghi chú xét duyệt
            <textarea
              ref={reasonRef}
              value={reason}
              maxLength={2000}
              rows={3}
              disabled={busy}
              onChange={(event) => {
                setReason(event.target.value);
                setError("");
              }}
              placeholder="Nội dung cần bổ sung hoặc lý do từ chối…"
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button
            type="button"
            data-variant="primary"
            disabled={busy}
            onClick={() => submit("approved")}
          >
            Duyệt hồ sơ
          </button>
          <button
            type="button"
            data-variant="warning"
            disabled={busy}
            onClick={() => submit("supplement_requested")}
          >
            Yêu cầu bổ sung
          </button>
          <button
            type="button"
            data-variant="danger"
            disabled={busy}
            onClick={() => submit("rejected")}
          >
            Từ chối
          </button>
          <small>Sau khi xử lý sẽ chuyển sang hồ sơ chờ duyệt tiếp theo.</small>
        </div>
      )}
    </aside>
  );
}

export default function DocumentReviewWorkspace({
  rows,
  page,
  statusFilter,
  busy,
  onPage,
  onReview,
  initialDocumentId,
}: {
  initialDocumentId?: string;
  rows: DocumentRecord[];
  page: number;
  statusFilter: string;
  busy: boolean;
  onPage: (page: number) => void;
  onReview: (
    row: DocumentRecord,
    status: string,
    reason: string,
  ) => Promise<boolean>;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(
    initialDocumentId || null,
  );
  const listRef = useListPageScroll(page);
  const pageRows = rows.slice((page - 1) * 10, page * 10);
  function select(row: DocumentRecord) {
    if (busy) return;
    setSelectedId(row.id);
    onPage(Math.floor(rows.findIndex((item) => item.id === row.id) / 10) + 1);
  }
  const active = pageRows.find((row) => row.id === selectedId) || pageRows[0];
  if (!active)
    return <p className={styles.empty}>Không có hồ sơ phù hợp với bộ lọc.</p>;
  return (
    <div className={styles.workspace} aria-busy={busy}>
      <nav className={styles.queue} aria-label="Danh sách hồ sơ xét duyệt">
        <h2>Danh sách hồ sơ</h2>
        <div ref={listRef} data-list-scroll className={styles.queueItems}>
          {pageRows.map((row) => (
            <button
              key={row.id}
              type="button"
              aria-current={row.id === active.id ? "true" : undefined}
              disabled={busy}
              onClick={() => select(row)}
            >
              <strong>
                {row.hoTen} · {row.maHocVien}
              </strong>
              <span>{row.title}</span>
              <small>{statuses[row.status] || row.status}</small>
            </button>
          ))}
        </div>
      </nav>
      <div className={styles.viewerColumn}>
        <div className={styles.navigation}>
          <button
            type="button"
            disabled={busy || rows.indexOf(active) <= 0}
            onClick={() => select(rows[rows.indexOf(active) - 1])}
          >
            Hồ sơ trước
          </button>
          <span>
            {rows.indexOf(active) + 1} / {rows.length}
          </span>
          <button
            type="button"
            disabled={busy || rows.indexOf(active) >= rows.length - 1}
            onClick={() => select(rows[rows.indexOf(active) + 1])}
          >
            Hồ sơ tiếp
          </button>
        </div>
        {rows.filter((row) => row.maHocVien === active.maHocVien).length >
          1 && (
          <nav className={styles.relatedFiles} aria-label="Hồ sơ cùng học viên">
            {rows
              .filter((row) => row.maHocVien === active.maHocVien)
              .map((row) => (
                <button
                  key={row.id}
                  type="button"
                  disabled={busy}
                  aria-current={row.id === active.id ? "true" : undefined}
                  onClick={() => select(row)}
                >
                  {/\.(png|jpe?g)$/i.test(row.fileName) ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={"/api/student-documents/" + row.id + "/file"}
                        alt=""
                        loading="lazy"
                        width={36}
                        height={44}
                      />
                    </>
                  ) : (
                    <span aria-hidden="true" className={styles.pdfIcon}>
                      PDF
                    </span>
                  )}
                  <span>{row.title}</span>
                </button>
              ))}
          </nav>
        )}
        <DocumentPreview key={active.id} row={active} />
      </div>
      <ReviewInformation
        key={active.id + ":" + active.revision}
        row={active}
        busy={busy}
        onReview={(status, reason) => processVisible(active, status, reason)}
      />
    </div>
  );

  async function processVisible(
    row: DocumentRecord,
    status: string,
    reason: string,
  ) {
    const next = nextReviewDocument(rows, row.id, statusFilter);
    if (!(await onReview(row, status, reason))) return;
    if (next) {
      setSelectedId(next.id);
      onPage(next.page);
    }
  }
}
