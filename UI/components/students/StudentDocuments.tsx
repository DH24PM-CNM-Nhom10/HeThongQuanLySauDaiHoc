"use client";
import { useListPageScroll } from "../../lib/use-list-page-scroll";
import {
  filterDocuments,
  documentFormGroups,
  validateDocumentDates,
} from "../../../shared/student-documents.cjs";
import Link from "next/link";
import { displayFormValue } from "../../../shared/document-forms.cjs";
import type { DocumentForm } from "../../../shared/document-forms.cjs";
import ManagementHeader from "../shared/ManagementHeader";
import { useCallback, useEffect, useRef, useState } from "react";
import styles from "./StudentDocuments.module.css";
import DocumentReviewWorkspace from "./DocumentReviewWorkspace";
import {
  DocumentTypePicker,
  SubmittedDocumentList,
  DocumentReviewFilters,
} from "./DocumentArchiveBrowser";
const KINDS: Record<string, string> = {
  admission: "Hồ sơ nhập học",
  bachelor: "Văn bằng đại học",
  language: "Chứng chỉ ngoại ngữ",
  informatics: "Chứng chỉ tin học",
  evidence: "Minh chứng khác",
};
const STATUSES: Record<string, string> = {
  submitted: "Chờ xét duyệt",
  approved: "Đã công nhận",
  rejected: "Từ chối / Cần nộp lại",
  supplement_requested: "Yêu cầu bổ sung",
};
export type DocumentRecord = {
  id: string;
  maHocVien: string;
  hoTen: string;
  lop?: string;
  khoaHoc?: string;
  tenNganh?: string;
  kind: string;
  title: string;
  serial: string;
  issuer: string;
  issuedAt: string;
  fileName: string;
  size: number;
  createdAt: string;
  status: string;
  revision: number;
  formId?: string;
  formVersion?: number;
  formSnapshot?: DocumentForm;
  formValues?: Record<string, string>;
  reviewReason?: string;
  reviewedBy?: string;
};

export default function StudentDocuments({
  studentCode = "",
  review = false,
  historyOnly = false,
}: {
  studentCode?: string;
  review?: boolean;
  historyOnly?: boolean;
}) {
  const [detail, setDetail] = useState<DocumentRecord | null>(null);
  const detailDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (detail) detailDialog.current?.showModal();
    else detailDialog.current?.close();
  }, [detail]);
  const [formCatalog, setFormCatalog] = useState<
    { id: string; name: string; active?: boolean }[]
  >([]);
  const [form, setForm] = useState("");
  const [stage, setStage] = useState("all");
  const [classCode, setClassCode] = useState("");
  const [cohort, setCohort] = useState("");
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [rows, setRows] = useState<DocumentRecord[]>([]),
    [canReview, setCanReview] = useState(false);
  const [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const [search, setSearch] = useState(""),
    [kind, setKind] = useState(""),
    [status, setStatus] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [page, setPage] = useState(1);
  const listScrollRef = useListPageScroll(page, !loading);
  const reload = useCallback(async () => {
    const response = await fetch(
      "/api/student-documents" +
        (studentCode ? "?student=" + encodeURIComponent(studentCode) : ""),
      { cache: "no-store", credentials: "same-origin" },
    );
    const data = await response.json();
    if (!response.ok)
      throw new Error(data.message || "Không tải được hồ sơ minh chứng.");
    setRows(data.data);
    setCanReview(data.canReview);
    setFormCatalog(data.forms || []);
  }, [studentCode]);
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setLoading(true);
      return reload();
    })
      .catch((error) => {
        if (active) setMessage(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reload]);
  async function change(
    row: DocumentRecord,
    action: string,
    suppliedReason?: string,
  ): Promise<boolean> {
    if (busy) return false;
    const reason =
      suppliedReason !== undefined
        ? suppliedReason
        : action === "rejected"
          ? window.prompt("Lý do từ chối / yêu cầu nộp lại minh chứng")
          : "";
    if (
      ["rejected", "supplement_requested"].includes(action) &&
      !reason?.trim()
    )
      return false;
    if (
      action === "withdraw" &&
      !window.confirm(
        "Thu hồi hồ sơ này? Tệp và lịch sử vẫn được lưu để đối chiếu.",
      )
    )
      return false;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/student-documents/" + row.id, {
        method: action === "withdraw" ? "DELETE" : "PATCH",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          revision: row.revision,
          status: action,
          reason,
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.message || "Không cập nhật được hồ sơ.");
      await reload();
      setMessage("Đã cập nhật hồ sơ.");
      return true;
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Không cập nhật được hồ sơ.",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }
  const dateError = validateDocumentDates({ from, to });
  const filtered = dateError
    ? []
    : filterDocuments(rows, {
        from,
        to,
        search,
        kind,
        status,
        ...(review ? { form, stage, classCode, cohort } : {}),
      });
  async function exportExcel() {
    if (dateError) {
      setMessage(dateError);
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const params = new URLSearchParams({
        entity: "studentDocuments",
        from,
        to,
        search,
        kind,
        status,
        ...(review ? { form, stage, classCode, cohort } : {}),
        ...(studentCode ? { student: studentCode } : {}),
      });
      const response = await fetch("/api/export?" + params, {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!response.ok) {
        const body = await response.json();
        throw new Error(body.error || "Không xuất được Excel.");
      }
      const url = URL.createObjectURL(await response.blob()),
        link = document.createElement("a");
      link.href = url;
      link.download = `ho_so_tiep_nhan_${from || "tat_ca"}_${to || "tat_ca"}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Không xuất được Excel.",
      );
    } finally {
      setBusy(false);
    }
  }
  const groups = documentFormGroups(rows, formCatalog);
  const selectedGroup = groups.find((group) => group.key === form);
  const scopeRows = review && form ? filterDocuments(rows, { form }) : rows;
  const stageRows = dateError
    ? []
    : filterDocuments(scopeRows, { from, to, search, classCode, cohort });
  const stageCounts = {
    all: stageRows.length,
    pending: stageRows.filter((row) => row.status === "submitted").length,
    supplement: stageRows.filter((row) => row.status === "supplement_requested")
      .length,
    processed: stageRows.filter((row) =>
      ["approved", "rejected"].includes(row.status),
    ).length,
  };
  function chooseForm(value: string) {
    setForm(value);
    setReviewId(null);
    setStage("all");
    setStatus("");
    setKind("");
    setSearch("");
    setClassCode("");
    setCohort("");
    setFrom("");
    setTo("");
    setPage(1);
    setMessage("");
  }
  function changeReviewFilter(
    key: "search" | "from" | "to" | "cohort" | "classCode" | "stage",
    value: string,
  ) {
    const setters = {
      search: setSearch,
      from: setFrom,
      to: setTo,
      cohort: setCohort,
      classCode: setClassCode,
      stage: setStage,
    };
    setters[key](value);
    setPage(1);
    setReviewId(null);
    setMessage("");
  }
  async function downloadArchive() {
    if (!form || dateError || busy) return;
    setBusy(true);
    setMessage("");
    const params = new URLSearchParams({
      form,
      stage,
      classCode,
      cohort,
      from,
      to,
      search,
      ...(studentCode ? { student: studentCode } : {}),
    });
    try {
      const response = await fetch(
        "/api/student-documents/archive/check?" + params,
        { credentials: "same-origin", cache: "no-store" },
      );
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.message || "Không tạo được bộ tài liệu.");
      const link = document.createElement("a");
      link.href = "/api/student-documents/archive?" + params;
      link.download = "bo_ho_so.zip";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setMessage(
        "Đang tải bộ tài liệu gồm " +
          result.total +
          " lượt nộp. Trong ZIP có danh_sach.csv để đối chiếu tệp.",
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Không tạo được bộ tài liệu.",
      );
    } finally {
      setBusy(false);
    }
  }
  const totalPages = Math.max(1, Math.ceil(filtered.length / 10)),
    current = Math.min(page, totalPages);
  return (
    <section
      data-management-page={review ? "" : undefined}
      className={`${styles.panel} ${historyOnly ? styles.history : ""}`}
      aria-label="Hồ sơ nhập học và minh chứng"
    >
      {review ? (
        <ManagementHeader title="Hồ sơ và minh chứng">
          <button
            type="button"
            onClick={() =>
              void reload().catch((error) => setMessage(error.message))
            }
          >
            Tải lại
          </button>
        </ManagementHeader>
      ) : !historyOnly ? (
        <header>
          <div>
            <h2>
              {review
                ? "Tiếp nhận và xét duyệt hồ sơ"
                : "Hồ sơ nhập học, văn bằng và minh chứng"}
            </h2>
            <p>
              Nộp hồ sơ bản mềm tại đây. Hệ thống ghi nhận thời điểm nộp và
              chuyển đến Phòng đào tạo; bạn có thể theo dõi kết quả xử lý bên
              dưới.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              void reload().catch((error) => setMessage(error.message))
            }
          >
            Tải lại
          </button>
        </header>
      ) : null}
      {review && canReview && !form ? (
        <DocumentTypePicker groups={groups} onSelect={chooseForm} />
      ) : (
        <>
          {review && canReview && form && (
            <div className={styles.archiveHeading}>
              <div className={styles.buttons}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => chooseForm("")}
                >
                  ← Chọn loại hồ sơ khác
                </button>
                {reviewId && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setReviewId(null)}
                  >
                    Về danh sách học viên
                  </button>
                )}
              </div>
              <h2>{selectedGroup?.name || "Hồ sơ đã nộp"}</h2>
              <div className={styles.buttons}>
                <button
                  type="button"
                  data-variant="success"
                  disabled={busy || loading || !!dateError || !filtered.length}
                  onClick={() => void exportExcel()}
                >
                  Xuất danh sách Excel
                </button>
                <button
                  type="button"
                  data-variant="primary"
                  disabled={busy || loading || !!dateError || !filtered.length}
                  onClick={() => void downloadArchive()}
                >
                  Tải bộ tài liệu ZIP
                </button>
              </div>
            </div>
          )}
          <div className={styles.summary}>
            <span>
              Tổng lượt nộp <strong>{scopeRows.length}</strong>
            </span>
            <span>
              Chờ xử lý{" "}
              <strong>
                {scopeRows.filter((row) => row.status === "submitted").length}
              </strong>
            </span>
            <span>
              Đã công nhận{" "}
              <strong>
                {scopeRows.filter((row) => row.status === "approved").length}
              </strong>
            </span>
          </div>
          {message && (
            <p className={styles.message} role="status">
              {message}
            </p>
          )}
          {!loading && !canReview && !review && !historyOnly && (
            <p>
              <Link href="/ho-so">
                Chọn biểu mẫu để nộp văn bằng, chứng chỉ hoặc minh chứng
              </Link>
            </p>
          )}
          {review && canReview ? (
            <DocumentReviewFilters
              search={search}
              from={from}
              to={to}
              cohort={cohort}
              classCode={classCode}
              stage={stage}
              cohorts={[
                ...new Set(
                  scopeRows.map((row) => row.khoaHoc || "").filter(Boolean),
                ),
              ].sort()}
              classes={[
                ...new Set(
                  scopeRows
                    .filter((row) => !cohort || row.khoaHoc === cohort)
                    .map((row) => row.lop || "")
                    .filter(Boolean),
                ),
              ].sort()}
              counts={stageCounts}
              onChange={changeReviewFilter}
            />
          ) : (
            <>
              <div data-ui="filters" className={styles.filters}>
                {canReview && (
                  <>
                    <label className={styles.dateFilter}>
                      Từ ngày nộp
                      <input
                        type="date"
                        value={from}
                        max={to || undefined}
                        onChange={(event) => {
                          setFrom(event.target.value);
                          setPage(1);
                        }}
                      />
                    </label>
                    <label className={styles.dateFilter}>
                      Đến ngày nộp
                      <input
                        type="date"
                        value={to}
                        min={from || undefined}
                        onChange={(event) => {
                          setTo(event.target.value);
                          setPage(1);
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      data-variant="success"
                      className={styles.export}
                      disabled={busy || loading || !!dateError}
                      onClick={() => void exportExcel()}
                    >
                      Xuất Excel theo bộ lọc
                    </button>
                  </>
                )}
                <input
                  aria-label="Tìm hồ sơ"
                  placeholder="Tên, mã học viên, số hiệu hồ sơ"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
                <select
                  aria-label="Loại hồ sơ"
                  value={kind}
                  onChange={(e) => {
                    setKind(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">Tất cả loại hồ sơ</option>
                  {Object.entries(KINDS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Trạng thái hồ sơ"
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">Tất cả trạng thái</option>
                  {Object.entries(STATUSES).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
          {dateError && <p role="alert">{dateError}</p>}
          {canReview && (
            <p>
              Khoảng ngày tính theo thời điểm nộp, bao gồm cả ngày bắt đầu và
              kết thúc (giờ Việt Nam). Excel gồm toàn bộ hồ sơ theo bộ lọc,
              không chỉ trang đang xem.
            </p>
          )}
          {loading ? (
            <p role="status">Đang tải hồ sơ...</p>
          ) : review && canReview && !reviewId ? (
            <SubmittedDocumentList
              rows={filtered}
              page={current}
              busy={busy}
              onOpen={(row) => setReviewId(row.id)}
            />
          ) : review && canReview ? (
            <DocumentReviewWorkspace
              initialDocumentId={reviewId || undefined}
              rows={filtered}
              page={current}
              statusFilter={stage === "pending" ? "submitted" : status}
              busy={busy}
              onPage={setPage}
              onReview={(row, action, reason) => change(row, action, reason)}
            />
          ) : (
            <div
              ref={listScrollRef}
              data-list-scroll
              className={styles.scroll}
              tabIndex={0}
              role="region"
              aria-label="Bảng dữ liệu"
            >
              <table className="excel-grid" data-grid="excel">
                <thead>
                  <tr>
                    {!historyOnly && <th>Học viên</th>}
                    <th>Hồ sơ</th>
                    <th>{historyOnly ? "Ngày nộp" : "Văn bằng / chứng chỉ"}</th>
                    <th>Trạng thái</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered
                    .slice((current - 1) * 10, current * 10)
                    .map((row) => (
                      <tr key={row.id}>
                        {!historyOnly && (
                          <td>
                            {row.hoTen}
                            <small>{row.maHocVien}</small>
                          </td>
                        )}
                        <td>
                          <strong>{row.title}</strong>
                          <small>
                            {KINDS[row.kind]} ·{" "}
                            {new Date(row.createdAt).toLocaleString("vi-VN", {
                              timeZone: "Asia/Ho_Chi_Minh",
                            })}
                          </small>
                          <a
                            href={"/api/student-documents/" + row.id + "/file"}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {row.fileName}
                          </a>
                          <small>{Math.ceil(row.size / 1024)} KB</small>
                        </td>
                        <td>
                          {historyOnly ? (
                            new Date(row.createdAt).toLocaleString("vi-VN", {
                              timeZone: "Asia/Ho_Chi_Minh",
                            })
                          ) : (
                            <>
                              {row.serial || "Chưa có số hiệu"}
                              <small>{row.issuer}</small>
                              <small>{row.issuedAt}</small>
                            </>
                          )}
                        </td>
                        <td>
                          <span data-status={row.status}>
                            {STATUSES[row.status]}
                          </span>
                          {row.reviewReason && (
                            <small>{row.reviewReason}</small>
                          )}
                          {row.reviewedBy && (
                            <small>Xét duyệt: {row.reviewedBy}</small>
                          )}
                        </td>
                        <td>
                          <div className={styles.buttons}>
                            <button
                              type="button"
                              onClick={() => setDetail(row)}
                            >
                              Xem chi tiết
                            </button>
                            {canReview && row.status === "submitted" && (
                              <>
                                <button
                                  data-variant="primary"
                                  className={styles.primary}
                                  disabled={busy}
                                  onClick={() => void change(row, "approved")}
                                >
                                  Công nhận
                                </button>
                                <button
                                  data-variant="danger"
                                  className={styles.danger}
                                  disabled={busy}
                                  onClick={() => void change(row, "rejected")}
                                >
                                  Từ chối
                                </button>
                              </>
                            )}
                            {row.status !== "approved" && (
                              <button
                                disabled={busy}
                                onClick={() => void change(row, "withdraw")}
                              >
                                Thu hồi
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  {!filtered.length && (
                    <tr>
                      <td colSpan={historyOnly ? 4 : 5}>
                        Chưa có hồ sơ phù hợp.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
          <dialog
            ref={detailDialog}
            className={styles.detailDialog}
            aria-labelledby="submitted-document-title"
            onCancel={() => setDetail(null)}
          >
            {detail && (
              <>
                <header>
                  <div>
                    <h2 id="submitted-document-title">{detail.title}</h2>
                    <p>
                      {detail.hoTen} · {detail.maHocVien}
                    </p>
                  </div>
                  <button type="button" onClick={() => setDetail(null)}>
                    Đóng
                  </button>
                </header>
                <p>
                  {STATUSES[detail.status]} · Nộp lúc{" "}
                  {new Date(detail.createdAt).toLocaleString("vi-VN", {
                    timeZone: "Asia/Ho_Chi_Minh",
                  })}
                </p>
                {detail.reviewReason && (
                  <p>Ý kiến xử lý: {detail.reviewReason}</p>
                )}
                {detail.formSnapshot ? (
                  <dl className={styles.answerList}>
                    {detail.formSnapshot.fields
                      .filter((field) => !field.hidden)
                      .map((field) => (
                        <div key={field.key}>
                          <dt>{field.label}</dt>
                          <dd>
                            {displayFormValue(
                              field,
                              detail.formValues?.[field.key],
                            ) || "Chưa cung cấp"}
                          </dd>
                        </div>
                      ))}
                  </dl>
                ) : (
                  <dl className={styles.answerList}>
                    <div>
                      <dt>Số hiệu</dt>
                      <dd>{detail.serial || "Chưa có"}</dd>
                    </div>
                    <div>
                      <dt>Đơn vị cấp</dt>
                      <dd>{detail.issuer || "Chưa có"}</dd>
                    </div>
                    <div>
                      <dt>Ngày cấp</dt>
                      <dd>{detail.issuedAt || "Chưa có"}</dd>
                    </div>
                  </dl>
                )}
                <a
                  href={
                    "/api/student-documents/" + detail.id + "/file?download=1"
                  }
                >
                  Tải tệp đính kèm: {detail.fileName}
                </a>
              </>
            )}
          </dialog>
          <footer>
            <span>
              {filtered.length} hồ sơ · Trang {current}/{totalPages}
            </span>
            <button
              disabled={current <= 1}
              onClick={() => setPage(current - 1)}
            >
              Trước
            </button>
            <button
              disabled={current >= totalPages}
              onClick={() => setPage(current + 1)}
            >
              Sau
            </button>
          </footer>
        </>
      )}
    </section>
  );
}
