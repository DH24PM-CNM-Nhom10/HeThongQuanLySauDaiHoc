"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { dateISO } from "../../../shared/thesis-progress.cjs";
import type {
  FormField,
  DocumentForm,
} from "../../../shared/document-forms.cjs";
import StudentDocuments from "./StudentDocuments";
import DocumentFormManager from "./DocumentFormManager";
import styles from "./DocumentForms.module.css";
const GROUPS = [
  {
    id: "personal",
    label: "Hồ sơ cá nhân",
    description: "Nhập học, sơ yếu lý lịch và lý lịch khoa học",
    forms: [
      "admission",
      "personal-curriculum-vitae",
      "scientific-cv-original",
      "scientific-cv-defense",
    ],
  },
  {
    id: "certificates",
    label: "Văn bằng, chứng chỉ",
    description: "Nộp bằng đại học, chứng chỉ và minh chứng",
    forms: ["bachelor", "language", "informatics", "evidence"],
  },
  {
    id: "thesis",
    label: "Luận văn và bảo vệ",
    description: "Đề tài, tiến độ, đăng ký bảo vệ và chỉnh sửa",
    forms: [
      "thesis-topic-advisor-change",
      "thesis-defense-extension",
      "thesis-progress-report",
      "defense-registration",
      "advisor-review-submission",
      "thesis-information",
      "thesis-revision-explanation",
      "thesis-correction-confirmation",
    ],
  },
  {
    id: "graduation",
    label: "Hồ sơ tốt nghiệp",
    description: "Xét tốt nghiệp, ngoại ngữ và thông tin in bằng",
    forms: [
      "graduation-application",
      "language-outcome-recognition",
      "diploma-information-confirmation",
    ],
  },
];
function FormCatalogue({ forms }: { forms: DocumentForm[] }) {
  const [groupId, setGroupId] = useState("personal"),
    [query, setQuery] = useState("");
  const group = GROUPS.find((item) => item.id === groupId)!;
  const normalize = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .toLowerCase();
  const filtered = forms.filter(
    (form) =>
      (query.trim() ||
        (form.group
          ? form.group === group.id
          : group.forms.includes(form.id))) &&
      normalize(form.name).includes(normalize(query.trim())),
  );
  return (
    <div className={styles.catalogue}>
      <nav className={styles.categories} aria-label="Nhóm hồ sơ">
        <h2>Nhóm hồ sơ</h2>
        {GROUPS.map((item) => (
          <button
            type="button"
            key={item.id}
            aria-pressed={item.id === groupId}
            onClick={() => {
              setGroupId(item.id);
              setQuery("");
            }}
          >
            <span>{item.label}</span>
            <small>
              {
                forms.filter((form) =>
                  form.group
                    ? form.group === item.id
                    : item.forms.includes(form.id),
                ).length
              }
            </small>
          </button>
        ))}
      </nav>
      <section className={styles.catalogueList}>
        <div className={styles.listHeading}>
          <div>
            <h2>{query.trim() ? "Kết quả tìm kiếm" : group.label}</h2>
            <p>
              {query.trim()
                ? `${filtered.length} biểu mẫu phù hợp`
                : group.description}
            </p>
          </div>
          <label className={styles.search}>
            <span>Tìm biểu mẫu</span>
            <input
              type="search"
              placeholder="Nhập tên biểu mẫu..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        </div>
        <div className={styles.formList}>
          {filtered.map((form, index) => (
            <div key={form.id} className={styles.formRow}>
              <span className={styles.rowNumber}>
                {String(index + 1).padStart(2, "0")}
              </span>
              <div>
                <h3>
                  <Link href={"/ho-so/" + form.id}>{form.name}</Link>
                </h3>
                <p>
                  {form.id === "advisor-review-submission"
                    ? "Nộp bản nhận xét do cán bộ hướng dẫn lập và ký."
                    : form.sourceFiles
                      ? "Điền thông tin theo biểu mẫu của trường."
                      : "Kê khai và đính kèm bản mềm tài liệu."}
                </p>
              </div>
              <Link className={styles.rowAction} href={"/ho-so/" + form.id}>
                Điền hồ sơ
              </Link>
            </div>
          ))}
          {!filtered.length && (
            <p className={styles.empty}>
              Không tìm thấy biểu mẫu. Bạn thử tên khác hoặc chọn một nhóm hồ
              sơ.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
function AttachmentInput() {
  const [name, setName] = useState("");
  return (
    <label className={styles.attachment}>
      <span className={styles.attachmentTitle}>
        Bản mềm đính kèm <b>*</b>
      </span>
      <span>Chọn bản PDF, JPG hoặc PNG, tối đa 10 MB.</span>
      <input
        type="file"
        name="file"
        accept=".pdf,.jpg,.jpeg,.png"
        required
        onChange={(event) => setName(event.target.files?.[0]?.name || "")}
      />
      {name && <strong>Tệp đã chọn: {name}</strong>}
    </label>
  );
}
const identityKeys = new Set([
  "hoTen",
  "ngaySinh",
  "noiSinh",
  "maHocVien",
  "lop",
  "tenNganh",
  "khoaHoc",
  "soDienThoai",
  "email",
  "diaChi",
  "gioiTinh",
  "danToc",
  "cccd",
  "donViCongTac",
]);
function TableInput({ field }: { field: FormField }) {
  const [rows, setRows] = useState<Record<string, string>[]>(
    field.required ? [{}] : [],
  );
  const columns = field.columns || [];
  return (
    <fieldset className={styles.wide}>
      <legend>
        {field.label}
        {field.required ? " *" : ""}
      </legend>
      <input type="hidden" name={field.key} value={JSON.stringify(rows)} />
      <div className={styles.scroll}>
        <table>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.key}>{column.label}</th>
              ))}
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index}>
                {columns.map((column) => (
                  <td key={column.key}>
                    {column.type === "textarea" ? (
                      <textarea
                        aria-label={`${column.label}, dòng ${index + 1}`}
                        value={row[column.key] || ""}
                        rows={3}
                        maxLength={4000}
                        onChange={(event) =>
                          setRows(
                            rows.map((item, i) =>
                              i === index
                                ? { ...item, [column.key]: event.target.value }
                                : item,
                            ),
                          )
                        }
                      />
                    ) : (
                      <input
                        aria-label={`${column.label}, dòng ${index + 1}`}
                        type={column.type}
                        value={row[column.key] || ""}
                        maxLength={255}
                        step={column.type === "number" ? "any" : undefined}
                        onChange={(event) =>
                          setRows(
                            rows.map((item, i) =>
                              i === index
                                ? { ...item, [column.key]: event.target.value }
                                : item,
                            ),
                          )
                        }
                      />
                    )}
                  </td>
                ))}
                <td>
                  <button
                    type="button"
                    onClick={() => setRows(rows.filter((_, i) => i !== index))}
                  >
                    Bỏ dòng
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        type="button"
        disabled={rows.length >= 50}
        onClick={() => setRows([...rows, {}])}
      >
        Thêm dòng
      </button>
    </fieldset>
  );
}
function EntryField({
  field,
  defaults,
}: {
  field: FormField;
  defaults: Record<string, string>;
}) {
  const initial =
    field.defaultValue ||
    (field.profileKey ? defaults[field.profileKey] : "") ||
    "";
  if (field.hidden)
    return <input type="hidden" name={field.key} value={initial} />;
  if (field.type === "table") return <TableInput field={field} />;
  return (
    <label className={field.type === "textarea" ? styles.wide : undefined}>
      {field.label}
      {field.required ? " *" : ""}
      {field.type === "textarea" ? (
        <textarea
          name={field.key}
          defaultValue={initial}
          required={field.required}
          maxLength={4000}
          rows={4}
        />
      ) : field.type === "select" ? (
        <select
          name={field.key}
          defaultValue={initial}
          required={field.required}
        >
          <option value="">Chọn giá trị</option>
          {field.options?.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
      ) : (
        <input
          name={field.key}
          type={field.type}
          defaultValue={
            field.type === "date" ? dateISO(initial) || "" : initial
          }
          required={field.required}
          readOnly={field.readOnly}
          maxLength={255}
          step={field.type === "number" ? "any" : undefined}
        />
      )}
    </label>
  );
}
export default function DocumentForms({
  formId = "",
  manage = false,
}: {
  formId?: string;
  manage?: boolean;
}) {
  const [defaults, setDefaults] = useState<Record<string, string>>({});
  const [forms, setForms] = useState<DocumentForm[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [submitted, setSubmitted] = useState(false);
  async function load(signal?: AbortSignal) {
    const response = await fetch("/api/student-documents/forms", {
      cache: "no-store",
      signal,
    });
    const body = await response.json();
    if (!response.ok)
      throw new Error(body.message || "Không tải được biểu mẫu.");
    if (manage && !body.canManage)
      throw new Error("Chỉ Phòng đào tạo được quản lý biểu mẫu.");
    setForms(body.data);
    setDefaults(body.defaults || {});
  }
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    load(controller.signal)
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [manage]);
  const historyView = !manage && formId === "da-nop";
  const active = forms.find((form) => form.id === formId);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!active || manage) return;
    setBusy(true);
    setError("");
    setMessage("");
    const form = event.currentTarget,
      data = new FormData(form);
    try {
      const values = Object.fromEntries(
        active.fields.map((field) => [
          field.key,
          String(data.get(field.key) || ""),
        ]),
      );
      const payload = new FormData();
      payload.set("formId", active.id);
      payload.set("formVersion", String(active.version));
      payload.set("kind", active.kind);
      payload.set("values", JSON.stringify(values));
      for (const key of ["title", "serial", "issuer", "issuedAt"])
        payload.set(key, values[key] || "");
      payload.set("file", data.get("file") as File);
      const response = await fetch("/api/student-documents", {
        method: "POST",
        body: payload,
      });
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.message || "Không lưu được dữ liệu.");
      setSubmitted(true);
      setMessage(
        "Đã nộp hồ sơ và chuyển đến Phòng đào tạo. Bạn có thể theo dõi trong Hồ sơ đã nộp.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thực hiện được.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className={styles.root}
      data-management-page={manage ? "" : undefined}
    >
      <header className={styles.header}>
        <div>
          <h1>
            {manage
              ? "Biểu mẫu hồ sơ điện tử"
              : formId
                ? historyView
                  ? "Hồ sơ đã nộp"
                  : active?.name || "Nộp hồ sơ"
                : "Hồ sơ điện tử"}
          </h1>
        </div>
        {formId && !historyView && (
          <Link href="/ho-so">Quay lại danh sách biểu mẫu</Link>
        )}
      </header>
      {loading && <p role="status">Đang tải biểu mẫu...</p>}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className={styles.success} role="status">
          {message}
        </p>
      )}
      {!manage && (!formId || historyView) && (
        <nav className={styles.tabs} aria-label="Hồ sơ điện tử">
          <Link href="/ho-so" aria-current={!historyView ? "page" : undefined}>
            Nộp hồ sơ mới
          </Link>
          <Link
            href="/ho-so/da-nop"
            aria-current={historyView ? "page" : undefined}
          >
            Hồ sơ đã nộp
          </Link>
        </nav>
      )}
      {!loading && !formId && !manage && <FormCatalogue forms={forms} />}
      {!loading && historyView && <StudentDocuments historyOnly />}
      {!loading && manage && (
        <DocumentFormManager
          forms={forms.map((form) => ({
            ...form,
            group:
              form.group ||
              GROUPS.find((group) => group.forms.includes(form.id))?.id ||
              "personal",
          }))}
          onRefresh={load}
        />
      )}
      {!loading && formId && !historyView && !active && (
        <p>
          Không tìm thấy biểu mẫu. Hãy quay lại danh sách để chọn biểu mẫu hợp
          lệ.
        </p>
      )}
      {active && !manage && !submitted && (
        <div className={styles.entryLayout}>
          <form
            key={active.id + ":" + active.version}
            className={styles.form}
            onSubmit={submit}
          >
            {active.fields
              .filter((field) => field.hidden)
              .map((field) => (
                <EntryField key={field.key} field={field} defaults={defaults} />
              ))}
            {active.fields.some(
              (field) =>
                !field.hidden && identityKeys.has(field.profileKey || ""),
            ) && (
              <section className={styles.formSection}>
                <div className={styles.sectionHeading}>
                  <span>01</span>
                  <div>
                    <h2>Thông tin học viên</h2>
                    <p>
                      Thông tin có sẵn đã được điền gợi ý. Kiểm tra trước khi
                      nộp.
                    </p>
                  </div>
                </div>
                <div className={styles.fieldGrid}>
                  {active.fields
                    .filter(
                      (field) =>
                        !field.hidden &&
                        identityKeys.has(field.profileKey || ""),
                    )
                    .map((field) => (
                      <EntryField
                        key={field.key}
                        field={field}
                        defaults={defaults}
                      />
                    ))}
                </div>
              </section>
            )}
            <section className={styles.formSection}>
              <div className={styles.sectionHeading}>
                <span>02</span>
                <div>
                  <h2>Nội dung kê khai</h2>
                  <p>Các mục có dấu * cần được điền đầy đủ.</p>
                </div>
              </div>
              <div className={styles.fieldGrid}>
                {active.fields
                  .filter(
                    (field) =>
                      !field.hidden &&
                      !identityKeys.has(field.profileKey || ""),
                  )
                  .map((field) => (
                    <EntryField
                      key={field.key}
                      field={field}
                      defaults={defaults}
                    />
                  ))}
              </div>
            </section>
            <section className={styles.formSection}>
              <div className={styles.sectionHeading}>
                <span>03</span>
                <div>
                  <h2>Tệp đính kèm</h2>
                  <p>Đính kèm tài liệu tương ứng với biểu mẫu đang nộp.</p>
                </div>
              </div>
              <AttachmentInput />
            </section>
            <footer className={styles.submitBar}>
              <p>Hồ sơ sẽ được chuyển đến Phòng đào tạo để tiếp nhận.</p>
              <div>
                <Link href="/ho-so">Quay lại</Link>
                <button disabled={busy} type="submit">
                  {busy ? "Đang gửi..." : "Gửi hồ sơ"}
                </button>
              </div>
            </footer>
          </form>
          <aside className={styles.guidance}>
            <h2>Hướng dẫn nộp hồ sơ</h2>
            <ol>
              <li>Kiểm tra thông tin kê khai.</li>
              <li>Chọn đúng tệp bản mềm.</li>
              <li>Gửi và theo dõi kết quả tại Hồ sơ đã nộp.</li>
            </ol>
            {active.instructions && (
              <div className={styles.notes}>
                <h3>Lưu ý cho biểu mẫu này</h3>
                <p>{active.instructions}</p>
              </div>
            )}
            <Link href="/ho-so/da-nop">Xem hồ sơ đã nộp</Link>
          </aside>
        </div>
      )}

      {submitted && <Link href="/ho-so/da-nop">Xem hồ sơ đã nộp</Link>}
    </section>
  );
}
