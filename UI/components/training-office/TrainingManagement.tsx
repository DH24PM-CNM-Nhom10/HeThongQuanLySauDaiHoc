"use client";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import ManagementHeader from "../shared/ManagementHeader";
import styles from "../students/StudentManagementTable.module.css";
import layout from "./TrainingManagement.module.css";
type Mode = "classification" | "admissions" | "workforce";
type Row = Record<string, any>;
const kinds: Record<string, string> = {
  field: "Lĩnh vực",
  group: "Nhóm ngành",
  major: "Ngành",
};
const inputs = [
  ["annualTarget", "Chỉ tiêu cả năm"],
  ["target1", "Chỉ tiêu đợt 1"],
  ["admitted1", "Trúng tuyển đợt 1"],
  ["enrolled1", "Nhập học đợt 1"],
  ["target2", "Chỉ tiêu đợt 2"],
  ["admitted2", "Trúng tuyển đợt 2"],
  ["enrolled2", "Nhập học đợt 2"],
  ["existingLearners", "Đang đào tạo trước đợt tuyển sinh"],
  ["capacity", "Năng lực đào tạo được xác nhận"],
];
const titles = {
  classification: "Danh mục phân loại TT74",
  admissions: "Quy mô tuyển sinh",
  workforce: "Thống kê đội ngũ",
};
const columns: Record<Mode, [string, string][]> = {
  classification: [
    ["code", "Mã số"],
    ["name", "Tên phân loại"],
    ["kind", "Cấp phân loại"],
    ["parentCode", "Mã cha"],
  ],
  admissions: [
    ["year", "Năm tuyển sinh"],
    ["majorName", "Ngành"],
    ["annualTarget", "Chỉ tiêu cả năm"],
    ["target1", "Chỉ tiêu đợt 1"],
    ["admitted1", "Trúng tuyển đợt 1"],
    ["enrolled1", "Nhập học đợt 1"],
    ["rate1", "Tỷ lệ đợt 1"],
    ["target2", "Chỉ tiêu đợt 2"],
    ["admitted2", "Trúng tuyển đợt 2"],
    ["enrolled2", "Nhập học đợt 2"],
    ["rate2", "Tỷ lệ đợt 2"],
    ["admitted", "Tổng trúng tuyển"],
    ["enrolled", "Tổng nhập học"],
    ["rate", "Tỷ lệ so với chỉ tiêu năm"],
    ["existingLearners", "Đang đào tạo trước tuyển sinh"],
    ["scale", "Quy mô sau tuyển sinh"],
    ["capacity", "Năng lực đào tạo"],
    ["remaining", "Năng lực còn lại"],
    ["note", "Căn cứ / Ghi chú"],
  ],
  workforce: [
    ["category", "Nhóm thống kê"],
    ["label", "Phân loại"],
    ["count", "Số giảng viên"],
    ["rate", "Tỷ lệ trên đội ngũ được lọc"],
  ],
};
export default function TrainingManagement({ mode }: { mode: Mode }) {
  const [data, setData] = useState<Row[]>([]),
    [references, setReferences] = useState<Row[]>([]),
    [majors, setMajors] = useState<Row[]>([]),
    [units, setUnits] = useState<string[]>([]),
    [unit, setUnit] = useState(""),
    [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [q, setQ] = useState(""),
    [filter, setFilter] = useState(""),
    [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Row | null>(null),
    [formOpen, setFormOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [formError, setFormError] = useState(""),
    [code, setCode] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const load = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError("");
      try {
        const r = await fetch(
          "/api/training-management?" +
            new URLSearchParams({ type: mode, unit }),
          { cache: "no-store", signal },
        );
        const body = await r.json();
        if (!r.ok) throw new Error(body.message || "Không tải được dữ liệu.");
        if (signal?.aborted) return;
        setData(body.data || body.groups || []);
        setReferences(body.classifications || body.data || []);
        setMajors(body.majors || []);
        setUnits(body.units || []);
        setTotal(body.total || 0);
      } catch (e) {
        if (!signal?.aborted)
          setError(e instanceof Error ? e.message : "Không tải được dữ liệu.");
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [mode, unit],
  );
  useEffect(() => {
    const c = new AbortController();
    void load(c.signal);
    return () => c.abort();
  }, [load]);
  useEffect(() => {
    if (formOpen) dialog.current?.showModal();
  }, [formOpen]);
  const display = useCallback(
    (row: Row, key: string) => {
      const v = row[key];
      if (key === "kind") return kinds[v] || v;
      if (key === "label" && mode === "workforce")
        return (
          (row.category === "Phân loại TT74"
            ? references
            : row.category === "Ngành tham gia giảng dạy"
              ? majors
              : []
          ).find((r) => r.code === v)?.name || v
        );
      if (key.startsWith("rate"))
        return v == null
          ? "—"
          : (Number(v) * 100).toLocaleString("vi-VN", {
              maximumFractionDigits: 1,
            }) + "%";
      return v == null ? "Chưa cập nhật" : String(v);
    },
    [mode, references, majors],
  );
  const filtered = useMemo(
    () =>
      data
        .filter(
          (r) =>
            (!filter ||
              (mode === "classification"
                ? r.kind
                : mode === "workforce"
                  ? r.category
                  : r.year) === filter) &&
            columns[mode].some(([k]) =>
              display(r, k)
                .toLocaleLowerCase("vi")
                .includes(q.toLocaleLowerCase("vi")),
            ),
        )
        .sort((a, b) =>
          mode === "classification"
            ? a.code.localeCompare(b.code)
            : mode === "admissions"
              ? b.year.localeCompare(a.year) ||
                a.majorName.localeCompare(b.majorName, "vi")
              : a.category.localeCompare(b.category, "vi") || b.count - a.count,
        ),
    [data, filter, q, mode, display],
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 20)),
    current = Math.min(page, pages);
  function open(row: Row | null) {
    setEditing(row);
    setCode(row?.code || "");
    setFormError("");
    setFormOpen(true);
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setFormError("");
    try {
      const input = Object.fromEntries(new FormData(e.currentTarget));
      const r = await fetch("/api/training-management", {
        method: editing ? "PUT" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...input,
          type: mode,
          revision: editing?.revision,
        }),
      });
      const body = await r.json();
      if (!r.ok) throw new Error(body.message);
      setFormOpen(false);
      setMessage("Đã lưu dữ liệu.");
      await load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Không lưu được dữ liệu.");
    } finally {
      setBusy(false);
    }
  }
  async function remove(row: Row) {
    if (
      !confirm(
        "Xóa phân loại " +
          row.code +
          "? Danh mục có liên kết sẽ không được xóa.",
      )
    )
      return;
    setBusy(true);
    try {
      const r = await fetch("/api/training-management", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          type: mode,
          code: row.code,
          revision: row.revision,
        }),
      });
      const body = await r.json();
      if (!r.ok) throw new Error(body.message);
      setMessage("Đã xóa phân loại.");
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Không xóa được.");
    } finally {
      setBusy(false);
    }
  }
  async function exportExcel() {
    setBusy(true);
    try {
      const x = await import("xlsx"),
        book = x.utils.book_new();
      x.utils.book_append_sheet(
        book,
        x.utils.json_to_sheet(
          filtered.map((r) =>
            Object.fromEntries(
              columns[mode].map(([key, label]) => [
                label,
                key.startsWith("rate") || key === "kind" || key === "label"
                  ? display(r, key)
                  : (r[key] ?? ""),
              ]),
            ),
          ),
        ),
        "Du lieu",
      );
      x.writeFile(book, mode + ".xlsx");
    } catch {
      setMessage("Không xuất được Excel.");
    } finally {
      setBusy(false);
    }
  }
  const filters =
    mode === "classification"
      ? Object.entries(kinds)
      : mode === "workforce"
        ? [...new Set(data.map((r) => r.category))].map((v) => [v, v])
        : [...new Set(data.map((r) => r.year))]
            .sort()
            .reverse()
            .map((v) => [v, v]);
  return (
    <section data-management-page>
      <ManagementHeader
        title={titles[mode]}
        description={
          mode === "classification"
            ? "Phân cấp lĩnh vực, nhóm ngành và ngành theo danh mục tham chiếu từ file Excel."
            : mode === "admissions"
              ? "Theo dõi chỉ tiêu, kết quả nhập học và năng lực đào tạo theo năm, ngành."
              : "Thống kê hồ sơ giảng viên theo học hàm, học vị, đơn vị và chuyên môn."
        }
      >
        <button
          data-variant="success"
          disabled={loading || !!error || busy || !filtered.length}
          onClick={() => void exportExcel()}
        >
          Xuất Excel theo bộ lọc
        </button>
        {mode !== "workforce" && (
          <button
            data-variant="primary"
            disabled={loading || !!error || busy}
            onClick={() => open(null)}
          >
            Thêm {mode === "classification" ? "phân loại" : "kế hoạch"}
          </button>
        )}
        <button disabled={loading || busy} onClick={() => void load()}>
          Tải lại
        </button>
      </ManagementHeader>
      {mode === "workforce" && (
        <p className={layout.note}>
          Đội ngũ được lọc: <strong>{total} giảng viên</strong>. Một giảng viên
          có thể tham gia nhiều ngành; không cộng các nhóm thống kê thành tổng
          đội ngũ.
        </p>
      )}
      {mode === "admissions" && (
        <p className={layout.note}>
          Quy mô sau tuyển sinh = số đang đào tạo trước tuyển sinh + tổng nhập
          học. Năng lực còn lại = năng lực được xác nhận − quy mô sau tuyển
          sinh; số âm thể hiện vượt năng lực. Chỉ tiêu đợt 2 có thể là phần còn
          lại của chỉ tiêu năm.
        </p>
      )}
      {mode === "classification" && (
        <p className={layout.note}>
          Danh mục tham chiếu lấy từ sheet TT74 trong file bạn cung cấp; mã 2
          chữ số là lĩnh vực, 4 chữ số là nhóm ngành, 6 chữ số là ngành. Đây là
          phân loại chuyên môn, không phải mã ngành tuyển sinh thạc sĩ.
        </p>
      )}
      <div data-ui="filters">
        <label>
          Tìm kiếm
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Tìm mã, tên hoặc số liệu"
          />
        </label>
        <label>
          {mode === "classification"
            ? "Cấp phân loại"
            : mode === "workforce"
              ? "Nhóm thống kê"
              : "Năm tuyển sinh"}
          <select
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả</option>
            {filters.map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {mode === "workforce" && (
          <label>
            Đơn vị
            <select
              value={unit}
              onChange={(e) => {
                setUnit(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả đơn vị</option>
              {units.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        )}
        <span>{filtered.length} dòng</span>
      </div>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      <div
        className={layout.scroll}
        role="region"
        tabIndex={0}
        aria-label={titles[mode]}
      >
        <table className="excel-grid" data-grid="excel">
          <thead>
            <tr>
              <th>STT</th>
              {columns[mode].map(([k, label]) => (
                <th key={k}>{label}</th>
              ))}
              {mode !== "workforce" && <th>Thao tác</th>}
            </tr>
          </thead>
          <tbody>
            {loading || error || !filtered.length ? (
              <tr>
                <td colSpan={columns[mode].length + 2}>
                  {loading
                    ? "Đang tải..."
                    : error
                      ? "Không tải được dữ liệu."
                      : "Chưa có dữ liệu phù hợp."}
                </td>
              </tr>
            ) : (
              filtered.slice((current - 1) * 20, current * 20).map((r, i) => (
                <tr key={r.id || r.code || r.category + ":" + r.label}>
                  <td>{(current - 1) * 20 + i + 1}</td>
                  {columns[mode].map(([key]) => (
                    <td
                      key={key}
                      className={
                        key === "remaining" && r.remaining < 0
                          ? layout.negative
                          : undefined
                      }
                    >
                      {display(r, key)}
                    </td>
                  ))}
                  {mode !== "workforce" && (
                    <td>
                      <div className={layout.actions}>
                        <button
                          data-variant="warning"
                          disabled={busy || !!error}
                          onClick={() => open(r)}
                        >
                          Sửa
                        </button>
                        {mode === "classification" && (
                          <button
                            data-variant="danger"
                            disabled={busy || !!error}
                            onClick={() => void remove(r)}
                          >
                            Xóa
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <footer data-ui="pagination">
        <span>
          Trang {current}/{pages} · 20 dòng/trang
        </span>
        <div>
          <button disabled={current === 1} onClick={() => setPage(current - 1)}>
            Trang trước
          </button>
          <button
            disabled={current === pages}
            onClick={() => setPage(current + 1)}
          >
            Trang sau
          </button>
        </div>
      </footer>
      {formOpen && (
        <dialog
          ref={dialog}
          className={layout.dialog}
          aria-labelledby="training-editor"
          onCancel={(e) => {
            if (busy) e.preventDefault();
            else setFormOpen(false);
          }}
        >
          <form onSubmit={submit}>
            <header className={layout.heading}>
              <h2 id="training-editor">
                {editing ? "Sửa" : "Thêm"}{" "}
                {mode === "classification"
                  ? "phân loại TT74"
                  : "kế hoạch tuyển sinh"}
              </h2>
              <button
                type="button"
                disabled={busy}
                onClick={() => setFormOpen(false)}
              >
                Đóng
              </button>
            </header>
            <div className={styles.editFields}>
              {mode === "classification" ? (
                <>
                  <label>
                    Mã số
                    <input
                      name="code"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      readOnly={!!editing}
                      required
                      pattern="[0-9]{2}([0-9]{2}){0,2}"
                      maxLength={6}
                    />
                  </label>
                  <label>
                    Tên phân loại
                    <input
                      name="name"
                      defaultValue={editing?.name || ""}
                      required
                      maxLength={255}
                    />
                  </label>
                  <label>
                    Phân loại cha
                    <select
                      name="parentCode"
                      defaultValue={editing?.parentCode || ""}
                      required={code.length > 2}
                    >
                      <option value="">
                        {code.length === 2
                          ? "Không có (lĩnh vực)"
                          : "Chọn phân loại cha"}
                      </option>
                      {data
                        .filter(
                          (r) =>
                            r.code.length === code.length - 2 &&
                            code.startsWith(r.code),
                        )
                        .map((r) => (
                          <option key={r.code} value={r.code}>
                            {r.code} — {r.name}
                          </option>
                        ))}
                    </select>
                  </label>
                </>
              ) : (
                <>
                  <label>
                    Năm tuyển sinh
                    <input
                      name="year"
                      type="number"
                      min={1900}
                      max={2099}
                      defaultValue={editing?.year || new Date().getFullYear()}
                      readOnly={!!editing}
                      required
                    />
                  </label>
                  <label>
                    Ngành
                    <select
                      name="majorCode"
                      defaultValue={editing?.majorCode || ""}
                      disabled={!!editing}
                      required
                    >
                      <option value="">Chọn ngành</option>
                      {majors.map((r) => (
                        <option key={r.code} value={r.code}>
                          {r.code} — {r.name}
                        </option>
                      ))}
                    </select>
                    {editing && (
                      <input
                        type="hidden"
                        name="majorCode"
                        value={editing.majorCode}
                      />
                    )}
                  </label>
                  {inputs.map(([key, label]) => (
                    <label key={key}>
                      {label}
                      <input
                        name={key}
                        type="number"
                        min={0}
                        max={10000000}
                        step={1}
                        defaultValue={editing?.[key] ?? ""}
                        required={key !== "capacity"}
                      />
                    </label>
                  ))}
                  <label className={layout.full}>
                    Căn cứ / Ghi chú
                    <textarea
                      name="note"
                      maxLength={2000}
                      defaultValue={editing?.note || ""}
                    />
                  </label>
                </>
              )}
            </div>
            {formError && <p role="alert">{formError}</p>}
            <footer className={layout.actions}>
              <button
                type="button"
                disabled={busy}
                onClick={() => setFormOpen(false)}
              >
                Hủy
              </button>
              <button data-variant="primary" disabled={busy}>
                {busy ? "Đang lưu..." : "Lưu dữ liệu"}
              </button>
            </footer>
          </form>
        </dialog>
      )}
    </section>
  );
}
