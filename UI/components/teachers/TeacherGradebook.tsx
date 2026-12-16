"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  validMark,
  numericMark,
  parseGradeImport,
  type Marks,
} from "../../lib/grade-import";
import styles from "./TeacherGradebook.module.css";

type Assignment = {
  id: string;
  teacherId: string;
  courseCode: string;
  courseName: string;
  classCode: string;
  schoolYear: string;
  semester: string;
  trainingTrack?: "nghien_cuu" | "ung_dung";
};
type StudentRow = {
  maHocVien: string;
  hoTen: string;
  lop: string;
  processScore: number | null;
  examScore: number | null;
  totalScore: number | null;
  letterGrade: string | null;
  legacyScore?: number | null;
  updatedAt?: string;
};
type GradePolicy = {
  id: string;
  description: string;
  processWeight: number;
  examWeight: number;
  thresholds: { min: number; letter: string }[];
};
type Adjustment = {
  id: string;
  maHocVien: string;
  hoTen: string;
  processScore: number | null;
  examScore: number | null;
  reason: string;
  status: "pending" | "approved" | "rejected";
  note?: string;
};
const adjustmentLabels = {
  pending: "Chờ duyệt",
  approved: "Đã duyệt",
  rejected: "Từ chối",
};
type Gradebook = {
  success?: boolean;
  assignment: Assignment;
  students: StudentRow[];
  revision: number;
  status: string;
  requiresRecalculation?: boolean;
  courseConfigured?: boolean;
  gradingPolicy: GradePolicy | null;
  lockedAt?: string | null;
  adjustments?: Adjustment[];
  updatedAt?: string | null;
  message?: string | string[];
};
function gradePreview(marks: Marks, policy: GradePolicy | null) {
  const process = numericMark(marks.process);
  const exam = numericMark(marks.exam);
  if (
    !policy ||
    (process === null && policy.processWeight > 0) ||
    (exam === null && policy.examWeight > 0)
  )
    return { total: null as number | null, letter: "—" };
  const total =
    Math.round(
      ((process ?? 0) * policy.processWeight +
        (exam ?? 0) * policy.examWeight +
        Number.EPSILON) *
        100,
    ) / 100;
  return {
    total,
    letter: policy.thresholds.find((t) => total >= t.min)?.letter ?? "F",
  };
}
const safeCell = (value: unknown) => {
  const text = String(value ?? "");
  return /^[\s]*[=+@\-]/.test(text) ? `'${text}` : text;
};

/** Giảng viên nhập và lưu điểm trực tiếp trong mục Bảng điểm. */
export default function TeacherGradebook({
  readOnly = false,
}: {
  readOnly?: boolean;
}) {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [courseCode, setCourseCode] = useState("");
  const [assignmentId, setAssignmentId] = useState("");
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [values, setValues] = useState<Record<string, Marks>>({});
  const [policy, setPolicy] = useState<GradePolicy | null>(null);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [rosterError, setRosterError] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [courseConfigured, setCourseConfigured] = useState(false);
  const [rosterRefresh, setRosterRefresh] = useState(0);
  const [revision, setRevision] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [locked, setLocked] = useState(false);
  const [adjustments, setAdjustments] = useState<Adjustment[]>([]);
  const [request, setRequest] = useState({
    maHocVien: "",
    process: "",
    exam: "",
    reason: "",
  });
  const viewOnly = readOnly || locked;
  const fileInput = useRef<HTMLInputElement>(null);
  const assignmentRef = useRef(assignmentId);
  assignmentRef.current = assignmentId;
  const [importing, setImporting] = useState(false);
  const [importSource, setImportSource] = useState<{
    assignmentId: string;
    name: string;
    sheets: { name: string; rows: unknown[][] }[];
  } | null>(null);
  const [importSheet, setImportSheet] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch("/api/teacher-auth/assignments", {
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok)
          throw new Error(
            "Không tải được phân công. Hãy kiểm tra phiên giảng viên và Backend.",
          );
        const result: { data?: Assignment[] } = await response.json();
        if (controller.signal.aborted) return;
        const list = Array.isArray(result.data) ? result.data : [];
        setAssignments(list);
        if (list.length) {
          setCourseCode(list[0].courseCode);
          setAssignmentId(list[0].id);
        }
      } catch (error) {
        if (!controller.signal.aborted)
          setLoadError(
            error instanceof Error ? error.message : "Không tải được phân công",
          );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, []);

  const courses = useMemo(() => {
    const byCourse = new Map<
      string,
      { code: string; name: string; classes: number }
    >();
    for (const row of assignments) {
      const old = byCourse.get(row.courseCode);
      if (old) old.classes += 1;
      else
        byCourse.set(row.courseCode, {
          code: row.courseCode,
          name: row.courseName,
          classes: 1,
        });
    }
    return [...byCourse.values()].sort((a, b) =>
      a.name.localeCompare(b.name, "vi"),
    );
  }, [assignments]);
  const classesForCourse = useMemo(
    () => assignments.filter((row) => row.courseCode === courseCode),
    [assignments, courseCode],
  );
  const selected = assignments.find((row) => row.id === assignmentId);
  const hasInvalid = students.some((row) => {
    const marks = values[row.maHocVien] || { process: "", exam: "" };
    return !validMark(marks.process) || !validMark(marks.exam);
  });
  const completeCount = students.filter(
    (row) =>
      gradePreview(values[row.maHocVien] || { process: "", exam: "" }, policy)
        .total !== null,
  ).length;

  function moveScoreCell(
    event: KeyboardEvent<HTMLInputElement>,
    row: number,
    column: number,
  ) {
    if (
      event.nativeEvent.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    )
      return;
    const input = event.currentTarget;
    let nextRow = row;
    let nextColumn = column;
    switch (event.key) {
      case "Enter":
        nextRow += event.shiftKey ? -1 : 1;
        break;
      case "ArrowUp":
        nextRow--;
        break;
      case "ArrowDown":
        nextRow++;
        break;
      case "ArrowLeft":
        if (input.selectionStart !== 0 || input.selectionEnd !== 0) return;
        nextColumn--;
        break;
      case "ArrowRight":
        if (
          input.selectionStart !== input.value.length ||
          input.selectionEnd !== input.value.length
        )
          return;
        nextColumn++;
        break;
      default:
        return;
    }
    event.preventDefault();
    const next = input
      .closest("table")
      ?.querySelector<HTMLInputElement>(
        `input[data-score-row="${nextRow}"][data-score-column="${nextColumn}"]:not(:disabled)`,
      );
    next?.focus();
    next?.select();
  }

  const allowLeave = () =>
    readOnly ||
    !dirty ||
    window.confirm("Có điểm chưa lưu. Bạn có muốn bỏ thay đổi để chuyển mục?");
  const chooseCourse = (code: string) => {
    if (importing || saving || code === courseCode || !allowLeave()) return;
    setImportSource(null);
    const first = assignments.find((row) => row.courseCode === code);
    setCourseCode(code);
    setAssignmentId(first?.id || "");
    setDirty(false);
    setMessage("");
  };
  const chooseClass = (id: string) => {
    if (importing || saving || id === assignmentId || !allowLeave()) return;
    setImportSource(null);
    setAssignmentId(id);
    setDirty(false);
    setMessage("");
  };

  useEffect(() => {
    if (!assignmentId) {
      setStudents([]);
      setValues({});
      setPolicy(null);
      return;
    }
    const controller = new AbortController();
    setRosterLoading(true);
    setRosterError("");
    setStudents([]);
    setValues({});
    setPolicy(null);
    setLocked(false);
    setAdjustments([]);
    setRequest({ maHocVien: "", process: "", exam: "", reason: "" });
    void (async () => {
      try {
        const response = await fetch(
          `/api/teacher-auth/gradebook/${encodeURIComponent(assignmentId)}`,
          {
            credentials: "same-origin",
            cache: "no-store",
            signal: controller.signal,
          },
        );
        const body: Gradebook = await response.json();
        if (!response.ok)
          throw new Error(
            Array.isArray(body.message)
              ? body.message.join(", ")
              : body.message || "Không tải được bảng điểm",
          );
        if (controller.signal.aborted) return;
        setRevision(body.revision);
        setLocked(body.status === "locked");
        setAdjustments(body.adjustments || []);
        setStudents(body.students || []);
        setPolicy(body.gradingPolicy || null);
        setCourseConfigured(!!body.courseConfigured);
        setValues(
          Object.fromEntries(
            (body.students || []).map((row) => [
              row.maHocVien,
              {
                process:
                  row.processScore == null ? "" : String(row.processScore),
                exam: row.examScore == null ? "" : String(row.examScore),
              },
            ]),
          ),
        );
        setDirty(!!body.requiresRecalculation);
      } catch (error) {
        if (!controller.signal.aborted)
          setRosterError(
            error instanceof Error ? error.message : "Không tải được bảng điểm",
          );
      } finally {
        if (!controller.signal.aborted) setRosterLoading(false);
      }
    })();
    return () => controller.abort();
  }, [assignmentId, rosterRefresh]);

  const save = async () => {
    if (
      viewOnly ||
      !selected ||
      saving ||
      importing ||
      importSource ||
      rosterLoading ||
      hasInvalid ||
      !students.length
    )
      return;
    setSaving(true);
    setMessage("");
    try {
      const scores = students.map((row) => ({
        maHocVien: row.maHocVien,
        processScore: numericMark(values[row.maHocVien]?.process || ""),
        examScore: numericMark(values[row.maHocVien]?.exam || ""),
      }));
      const response = await fetch(
        `/api/teacher-auth/gradebook/${encodeURIComponent(selected.id)}`,
        {
          method: "PUT",
          credentials: "same-origin",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ scores, revision }),
        },
      );
      const body: {
        success?: boolean;
        message?: string | string[];
        updatedAt?: string;
        revision?: number;
        status?: string;
      } = await response.json();
      if (!response.ok || !body.success)
        throw new Error(
          Array.isArray(body.message)
            ? body.message.join(", ")
            : body.message || "Không lưu được bảng điểm",
        );
      setRevision(body.revision ?? revision);
      setDirty(false);
      setMessage("Đã lưu bảng điểm thành công.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Có lỗi khi lưu điểm",
      );
    } finally {
      setSaving(false);
    }
  };

  const syncRoster = async () => {
    if (!selected || dirty || saving) return;
    setSaving(true);
    try {
      const r = await fetch(
        `/api/teacher-auth/gradebook/${encodeURIComponent(selected.id)}/sync-roster`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ revision }),
        },
      );
      const d = await r.json();
      if (!r.ok) throw new Error(d.message);
      setRosterRefresh((n) => n + 1);
    } catch (e) {
      setMessage(
        e instanceof Error ? e.message : "Không cập nhật được danh sách.",
      );
    } finally {
      setSaving(false);
    }
  };

  async function postGradebook(path: string, payload: object, done: string) {
    if (!selected || saving) return false;
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch(
        `/api/teacher-auth/gradebook/${encodeURIComponent(selected.id)}/${path}`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || "Không thực hiện được");
      setRosterRefresh((n) => n + 1);
      setMessage(done);
      return true;
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Không thực hiện được",
      );
      return false;
    } finally {
      setSaving(false);
    }
  }

  const lock = async () => {
    if (viewOnly || dirty || importSource) return;
    if (
      !window.confirm(
        "Sau khi khóa, học viên sẽ thấy điểm và bạn không sửa trực tiếp được nữa. Nộp và khóa bảng điểm?",
      )
    )
      return;
    await postGradebook("lock", { revision }, "Đã khóa bảng điểm.");
  };

  const chooseRequestStudent = (code: string) => {
    const row = students.find((item) => item.maHocVien === code);
    setRequest({
      maHocVien: code,
      process: String(row?.processScore ?? ""),
      exam: String(row?.examScore ?? ""),
      reason: "",
    });
  };

  const sendRequest = async () => {
    if (!validMark(request.process) || !validMark(request.exam)) {
      setMessage("Điểm từ 0–10, tối đa hai chữ số thập phân.");
      return;
    }
    const sent = await postGradebook(
      "adjustments",
      {
        maHocVien: request.maHocVien,
        processScore: numericMark(request.process),
        examScore: numericMark(request.exam),
        reason: request.reason,
      },
      "Đã gửi đề nghị sửa điểm đến phòng Khảo thí.",
    );
    if (sent)
      setRequest({ maHocVien: "", process: "", exam: "", reason: "" });
  };

  const importPreview = useMemo(() => {
    const sheet = importSource?.sheets.find((row) => row.name === importSheet);
    if (!sheet || !selected || importSource?.assignmentId !== assignmentId)
      return null;
    try {
      return {
        result: parseGradeImport(sheet.rows, {
          codes: students.map((student) => student.maHocVien),
          assignmentId,
          courseCode: selected.courseCode,
          classCode: selected.classCode,
        }),
        error: "",
      };
    } catch (error) {
      return {
        result: null,
        error:
          error instanceof Error
            ? error.message
            : "Không đọc được điểm trong file.",
      };
    }
  }, [importSource, importSheet, assignmentId, selected, students]);

  async function readExcel(file: File) {
    if (viewOnly || importing || saving || rosterLoading || !students.length)
      return;
    const target = assignmentId;
    setImporting(true);
    setImportSource(null);
    setMessage("");
    try {
      const XLSX = await import("xlsx");
      const workbook = /\.csv$/i.test(file.name)
        ? XLSX.read(await file.text(), {
            type: "string",
            codepage: 65001,
            raw: true,
          })
        : XLSX.read(await file.arrayBuffer(), { type: "array" });
      const sheets = workbook.SheetNames.map((name) => ({
        name,
        rows: XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[name], {
          header: 1,
          defval: null,
          blankrows: true,
          raw: true,
        }),
      }));
      if (!sheets.length) throw new Error("File chưa có trang tính.");
      if (assignmentRef.current !== target) return;
      setImportSheet(sheets[0].name);
      setImportSource({ assignmentId: target, name: file.name, sheets });
    } catch (error) {
      if (assignmentRef.current === target)
        setMessage(
          error instanceof Error ? error.message : "Không đọc được file Excel.",
        );
    } finally {
      setImporting(false);
    }
  }

  function applyExcel() {
    if (
      !importPreview?.result ||
      importSource?.assignmentId !== assignmentId ||
      saving ||
      viewOnly
    )
      return;
    const { changes, skipped } = importPreview.result;
    const changed = changes.filter((row) => {
      const previous = values[row.code] || { process: "", exam: "" };
      return (
        (row.process !== undefined &&
          numericMark(previous.process) !== numericMark(row.process)) ||
        (row.exam !== undefined &&
          numericMark(previous.exam) !== numericMark(row.exam))
      );
    });
    setValues((previous) => {
      const next = { ...previous };
      for (const row of changes) {
        const { code, ...marks } = row;
        next[code] = { process: "", exam: "", ...previous[code], ...marks };
      }
      return next;
    });
    if (changed.length) setDirty(true);
    setImportSource(null);
    setMessage(
      `Đã cập nhật điểm của ${changed.length} học viên vào lưới. Bỏ qua ${skipped} dòng ngoài danh sách lớp.`,
    );
  }

  const exportExcel = async () => {
    if (!selected || !students.length || exporting) return;
    if (
      dirty &&
      !window.confirm(
        "Bảng điểm có thay đổi chưa lưu. Xuất Excel theo nội dung đang hiển thị?",
      )
    )
      return;
    setExporting(true);
    try {
      const XLSX = await import("xlsx");
      const rows = students.map((s, i) => {
        const marks = values[s.maHocVien] || { process: "", exam: "" };
        const unchanged = numericMark(marks.process) === s.processScore && numericMark(marks.exam) === s.examScore;
        const grade = !policy && unchanged ? {total:s.totalScore,letter:s.letterGrade || "—"} : gradePreview(marks, policy);
        return {
          STT: i + 1,
          "Mã học viên": safeCell(s.maHocVien),
          "Họ và tên": safeCell(s.hoTen),
          "Điểm quá trình": numericMark(marks.process),
          "Điểm thi kết thúc": numericMark(marks.exam),
          "Điểm tổng kết (tạm tính)": grade.total ?? (unchanged ? s.legacyScore : null) ?? "",
          "Điểm chữ (tham khảo)": grade.total === null ? "" : grade.letter,
        };
      });
      const sheet = XLSX.utils.json_to_sheet(rows);
      const notes = [
        ["Mã phân công", selected.id],
        ["Học phần", safeCell(selected.courseName)],
        ["Mã học phần", safeCell(selected.courseCode)],
        ["Lớp", safeCell(selected.classCode)],
        ["Năm học / HK", `${selected.schoolYear} - HK${selected.semester}`],
        ["Chú ý", policy?.description || "Chưa có quy tắc tính điểm"],
        ["Trạng thái", locked ? "Đã khóa" : "Chưa khóa"],
        [],
      ];
      XLSX.utils.sheet_add_aoa(sheet, notes, { origin: `A${rows.length + 4}` });
      sheet["!cols"] = [
        { wch: 7 },
        { wch: 18 },
        { wch: 28 },
        { wch: 20 },
        { wch: 22 },
        { wch: 27 },
        { wch: 22 },
      ];
      const book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(book, sheet, "Bang diem");
      const safe = (t: string) => t.replace(/[^A-Za-z0-9_-]/g, "_");
      XLSX.writeFile(
        book,
        `Bang_diem_${safe(selected.courseCode)}_${safe(selected.classCode)}_${safe(selected.schoolYear)}_HK${safe(selected.semester)}.xlsx`,
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? `Không xuất được Excel: ${error.message}`
          : "Không xuất được Excel",
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className={`${styles.page} ${readOnly ? styles.readOnlyPage : ""}`}>
      <div className={styles.topBar}>
        <div className={styles.selectGroup}>
          <label htmlFor={readOnly ? "view-course" : "edit-course"}>
            Học phần được phân công
          </label>
          <select
            id={readOnly ? "view-course" : "edit-course"}
            value={courseCode}
            onChange={(e) => chooseCourse(e.target.value)}
            disabled={!courses.length || saving || importing}
          >
            {!courses.length && <option value="">Chưa có học phần</option>}
            {courses.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} – {c.name} ({c.classes} lớp)
              </option>
            ))}
          </select>
        </div>
        <div className={styles.selectGroup}>
          <label htmlFor={readOnly ? "view-class" : "edit-class"}>
            Lớp được phân công
          </label>
          <select
            id={readOnly ? "view-class" : "edit-class"}
            value={assignmentId}
            onChange={(e) => chooseClass(e.target.value)}
            disabled={!selected || saving || importing || rosterLoading}
          >
            {classesForCourse.map((row) => (
              <option key={row.id} value={row.id}>
                {row.classCode} · {row.schoolYear} · HK{row.semester}
              </option>
            ))}
          </select>
        </div>
        {readOnly && <span className={styles.readOnlyTag}>Chỉ xem</span>}
      </div>
      {loading && (
        <div className={styles.notice}>Đang tải học phần được phân công...</div>
      )}
      {loadError && (
        <div role="alert" className={styles.error}>
          {loadError}
        </div>
      )}
      {!loading && !loadError && assignments.length === 0 && (
        <div className={styles.notice}>
          Chưa có phân công chính thức cho tài khoản này.
        </div>
      )}
      {!loading && !loadError && selected && (
        <section className={styles.mainPanel}>
          <div className={styles.classInfo}>
            <h2>{selected.courseName}</h2>
            <div className={styles.gradeActions}>
              {!viewOnly && (
                <>
                  <input
                    ref={fileInput}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    hidden
                    aria-label="Chọn file nhập điểm Excel"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) void readExcel(file);
                    }}
                  />
                  <button
                    type="button"
                    className={styles.importButton}
                    disabled={
                      importing || saving || rosterLoading || !students.length
                    }
                    onClick={() => fileInput.current?.click()}
                  >
                    {importing ? "Đang đọc Excel..." : "Nhập điểm Excel"}
                  </button>
                </>
              )}
              <button
                type="button"
                className={styles.exportButton}
                disabled={!students.length || exporting || rosterLoading}
                onClick={() => void exportExcel()}
              >
                {exporting ? "Đang xuất..." : "Xuất Excel (.xlsx)"}
              </button>
            </div>
          </div>
          {rosterLoading && (
            <p className={styles.notice}>Đang tải danh sách học viên...</p>
          )}
          {rosterError && (
            <p className={styles.error} role="alert">
              {rosterError}
            </p>
          )}
          {!rosterLoading && !rosterError && (
            <>
              {importSource && (
                <section
                  className={styles.importPanel}
                  aria-label="Xem trước điểm Excel"
                >
                  <div className={styles.gradeActions}>
                    <strong>{importSource.name}</strong>
                    <label>
                      Trang tính{" "}
                      <select
                        value={importSheet}
                        onChange={(event) => setImportSheet(event.target.value)}
                      >
                        {importSource.sheets.map((sheet) => (
                          <option key={sheet.name}>{sheet.name}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <p>
                    Ghép theo mã học viên. Ô điểm trống trong Excel sẽ giữ điểm
                    đang có.
                  </p>
                  {importPreview?.error && (
                    <p role="alert" className={styles.error}>
                      {importPreview.error}
                    </p>
                  )}
                  {importPreview?.result && (
                    <p role="status">
                      Có {importPreview.result.changes.length} học viên khớp
                      lớp. Bỏ qua {importPreview.result.skipped} dòng ngoài danh
                      sách.
                    </p>
                  )}
                  <div className={styles.gradeActions}>
                    <button
                      type="button"
                      className={styles.importButton}
                      disabled={!importPreview?.result || saving}
                      onClick={applyExcel}
                    >
                      Áp dụng vào lưới
                    </button>
                    <button
                      type="button"
                      className={styles.exportButton}
                      onClick={() => setImportSource(null)}
                    >
                      Hủy nhập
                    </button>
                  </div>
                </section>
              )}
              {!viewOnly && (
                <p className={styles.sheetHint}>
                  Nhập điểm vào ô. Tab chuyển ô tiếp theo, Enter xuống dòng,
                  Shift + Enter lên dòng.
                </p>
              )}
              <div
                className={`${styles.tableScroll} ${styles.spreadsheet}`}
                tabIndex={0}
                role="region"
                aria-label="Bảng dữ liệu"
              >
                <table
                  data-grid="excel"
                  className={"excel-grid " + styles.table}
                  aria-label="Bảng nhập điểm học viên"
                >
                  <colgroup>
                    <col style={{ width: 48 }} />
                    <col style={{ width: 140 }} />
                    <col style={{ width: 220 }} />
                    <col />
                    <col />
                    <col />
                    <col style={{ width: 90 }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th scope="col">STT</th>
                      <th scope="col">Mã học viên</th>
                      <th scope="col">Họ và tên</th>
                      <th scope="col">Điểm quá trình</th>
                      <th scope="col">Thi kết thúc</th>
                      <th scope="col">Tổng kết (10)</th>
                      <th scope="col">Điểm chữ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((student, index) => {
                      const marks = values[student.maHocVien] || {
                        process: "",
                        exam: "",
                      };
                      const unchanged = numericMark(marks.process) === student.processScore && numericMark(marks.exam) === student.examScore;
                      const result = !policy && unchanged ? {total: student.totalScore, letter: student.letterGrade || "—"} : gradePreview(marks, policy);
                      return (
                        <tr key={student.maHocVien}>
                          <td>{index + 1}</td>
                          <td>{student.maHocVien}</td>
                          <td>
                            <strong>{student.hoTen}</strong>
                          </td>
                          <td className={styles.scoreCell}>
                            {viewOnly ? (
                              <span>{marks.process || "—"}</span>
                            ) : (
                              <input
                                aria-label={`Điểm quá trình ${student.hoTen}`}
                                aria-invalid={!validMark(marks.process)}
                                className={`${styles.scoreInput} ${!validMark(marks.process) ? styles.invalid : ""}`}
                                type="text"
                                inputMode="decimal"
                                autoComplete="off"
                                data-score-row={index}
                                data-score-column={0}
                                onKeyDown={(event) =>
                                  moveScoreCell(event, index, 0)
                                }
                                placeholder="—"
                                value={marks.process}
                                disabled={saving}
                                onChange={(e) => {
                                  setValues((old) => ({
                                    ...old,
                                    [student.maHocVien]: {
                                      ...marks,
                                      process: e.target.value,
                                    },
                                  }));
                                  setDirty(true);
                                  setMessage("");
                                }}
                              />
                            )}
                          </td>
                          <td className={styles.scoreCell}>
                            {viewOnly ? (
                              <span>{marks.exam || "—"}</span>
                            ) : (
                              <input
                                aria-label={`Điểm thi ${student.hoTen}`}
                                aria-invalid={!validMark(marks.exam)}
                                className={`${styles.scoreInput} ${!validMark(marks.exam) ? styles.invalid : ""}`}
                                type="text"
                                inputMode="decimal"
                                autoComplete="off"
                                data-score-row={index}
                                data-score-column={1}
                                onKeyDown={(event) =>
                                  moveScoreCell(event, index, 1)
                                }
                                placeholder="—"
                                value={marks.exam}
                                disabled={saving}
                                onChange={(e) => {
                                  setValues((old) => ({
                                    ...old,
                                    [student.maHocVien]: {
                                      ...marks,
                                      exam: e.target.value,
                                    },
                                  }));
                                  setDirty(true);
                                  setMessage("");
                                }}
                              />
                            )}
                          </td>
                          <td className={styles.strongValue}>
                            {result.total === null
                              ? (unchanged ? student.legacyScore ?? "—" : "—")
                              : result.total.toFixed(2)}
                            {result.total === null && unchanged &&
                              student.legacyScore != null && (
                                <small>Điểm cũ</small>
                              )}
                          </td>
                          <td>
                            {result.total === null ? (
                              "—"
                            ) : (
                              <span className={styles.letter}>
                                {result.letter}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {students.length === 0 && (
                <p className={styles.notice}>
                  Lớp này chưa có học viên thạc sĩ hợp lệ trong dữ liệu.
                </p>
              )}
              {!courseConfigured && (
                <p className={styles.error}>
                  Chưa có dữ liệu trọng số từ hệ thống chương trình đào tạo. Bạn vẫn có thể lưu điểm thành phần; hệ thống không tự tính điểm tổng kết hoặc GPA.
                </p>
              )}
              <p className={styles.notice}>
                Trạng thái bảng điểm:{" "}
                {locked
                  ? "Đã khóa. Học viên đã xem được điểm; muốn sửa phải gửi đề nghị."
                  : "Chưa khóa. Học viên chưa xem được điểm."}
              </p>
              {!viewOnly && (
                <div className={styles.footer}>
                  <button
                    type="button"
                    disabled={
                                      !dirty ||
                      saving ||
                      importing ||
                      Boolean(importSource) ||
                      rosterLoading ||
                      hasInvalid ||
                      !students.length
                    }
                    onClick={() => void save()}
                  >
                    {saving ? "Đang lưu..." : "Lưu bảng điểm"}
                  </button>
                  <button
                    type="button"
                    disabled={dirty || saving}
                    onClick={() => void syncRoster()}
                  >
                    Cập nhật danh sách học viên
                  </button>
                  <button
                    type="button"
                    disabled={
                      dirty ||
                      saving ||
                      importing ||
                      Boolean(importSource) ||
                      !students.length
                    }
                    onClick={() => void lock()}
                  >
                    Nộp và khóa
                  </button>
                </div>
              )}
              {!readOnly && locked && (
                <section className={styles.requestPanel}>
                  <h3>Đề nghị sửa điểm</h3>
                  <div className={styles.requestForm}>
                    <label>
                      Học viên
                      <select
                        value={request.maHocVien}
                        onChange={(e) => chooseRequestStudent(e.target.value)}
                      >
                        <option value="">Chọn học viên</option>
                        {students.map((s) => (
                          <option key={s.maHocVien} value={s.maHocVien}>
                            {s.maHocVien} – {s.hoTen}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Điểm quá trình mới
                      <input
                        inputMode="decimal"
                        value={request.process}
                        onChange={(e) =>
                          setRequest({ ...request, process: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      Điểm thi mới
                      <input
                        inputMode="decimal"
                        value={request.exam}
                        onChange={(e) =>
                          setRequest({ ...request, exam: e.target.value })
                        }
                      />
                    </label>
                    <label className={styles.requestReason}>
                      Lý do
                      <input
                        maxLength={500}
                        value={request.reason}
                        onChange={(e) =>
                          setRequest({ ...request, reason: e.target.value })
                        }
                      />
                    </label>
                    <button
                      type="button"
                      className={styles.importButton}
                      disabled={
                        saving || !request.maHocVien || !request.reason.trim()
                      }
                      onClick={() => void sendRequest()}
                    >
                      Gửi đề nghị
                    </button>
                  </div>
                  {adjustments.length > 0 && (
                    <ul>
                      {adjustments.map((item) => (
                        <li key={item.id}>
                          <strong>{item.hoTen}</strong>: quá trình{" "}
                          {item.processScore ?? "—"}, thi{" "}
                          {item.examScore ?? "—"}. Lý do: {item.reason}.{" "}
                          <b>{adjustmentLabels[item.status]}</b>
                          {item.note ? ` (${item.note})` : ""}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}
              {hasInvalid && !viewOnly && (
                <p className={styles.error} role="alert">
                  Điểm từ 0–10, tối đa hai chữ số thập phân.
                </p>
              )}
              {message && (
                <p
                  className={
                    message.startsWith("Đã") ? styles.success : styles.error
                  }
                  role="status"
                >
                  {message}
                </p>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
