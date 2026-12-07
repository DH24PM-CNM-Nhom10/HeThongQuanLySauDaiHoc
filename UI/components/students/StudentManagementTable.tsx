"use client";
import { useListPageScroll } from "../../lib/use-list-page-scroll";
import { trainingDeadlines } from "../../../shared/training-deadlines.cjs";
import ManagementHeader from "../shared/ManagementHeader";

import {
  useState,
  useEffect,
  useMemo,
  useCallback,
  type FormEvent,
} from "react";
import type { CatalogEntry } from "../../../shared/system-store.cjs";
import {
  studentStatus,
  STUDENT_STATUSES,
} from "../../../shared/student-status.cjs";
import { DB } from "../../lib/db";
import { ENTITY_SCHEMAS } from "../../lib/schemas";
import { parseVNStyleDate } from "../../lib/studentUtils";
import styles from "./StudentManagementTable.module.css";
import {
  studentCohort,
  filterStudents,
} from "../../../shared/student-profile.cjs";
import {
  studentPageScope,
  studentPageValues,
} from "../../lib/student-page-scope";

type StudentItem = Record<string, string>;

const fields = ENTITY_SCHEMAS.students.fields;
const graduationKeys = new Set([
  "ngayTotNghiep",
  "soQDTN",
  "ngayQDTN",
  "loaiTotNghiep",
]);
const languageKeys = new Set([
  "trangThaiCDRTA",
  "chuanDauRaTA",
  "ngayCongNhanCDRTA",
  "soQDCongNhanCDRTA",
  "ghiChuCDRTA",
]);
const extraThesisKeys = [
  "loaiDeTai",
  "soQDGiaoDeTai",
  "soQDChamLV",
  "ngayQDChamLV",
  "ngayGiaHan",
  "mienBaoVe",
  "canCuMienBaoVe",
];
const detailOnlyFields = new Set([
  ...extraThesisKeys,
  "danToc",
  "namTuyenSinh",
  "ngayChuyenTrangThai",
  ...graduationKeys,
  ...languageKeys,
  "email",
  "soDienThoai",
  "diaChi",
  "noiSinh",
  "donViCongTac",
  "hinhThucDaoTao",
  "thoiGianDaoTao",
  "ngayDuKienTotNghiep",
  "ngayHetHan",
  "tenLuanVan",
  "gvHuongDan1",
  "gvHuongDan2",
  "ngayQD",
  "trangThaiLv",
  "ngayBaoVe",
  "ngayTotNghiep",
]);
const statusOptions = STUDENT_STATUSES;

const calendarFields = new Set([
  "ngayQD",
  "ngayBaoVe",
  "ngayQDChamLV",
  "ngayGiaHan",
  "ngayChuyenTrangThai",
  "ngayQDTN",
  "ngayCongNhanCDRTA",
  "ngayNhapHoc",
  "ngaySinh",
  "ngayTotNghiep",
  "ngayDuKienTotNghiep",
  "ngayHetHan",
]);

function calendarValue(raw: string) {
  const value = raw.trim();
  const serial = Number(value);
  if (/^\d{5}(?:\.\d+)?$/.test(value) && serial >= 10000 && serial < 60000) {
    const date = new Date(
      Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000,
    );
    return date.toISOString().slice(0, 10);
  }
  const vn = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(value);
  const iso = vn
    ? `${vn[3]}-${vn[2].padStart(2, "0")}-${vn[1].padStart(2, "0")}`
    : (/^(\d{4}-\d{2}-\d{2})(?:[T ]|$)/.exec(value)?.[1] ?? "");
  const date = new Date(iso + "T00:00:00Z");
  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === iso
    ? iso
    : "";
}

function statusChoices() {
  return (
    <>
      <option value="" disabled>
        Chọn trạng thái
      </option>
      {statusOptions.map(({ key, label }) => (
        <option key={key} value={label}>
          {label}
        </option>
      ))}
    </>
  );
}

const aliases: Record<string, string[]> = {
  lop: ["class"],
  maHocVien: ["mahv", "id"],
  hoTen: ["name"],
  gioiTinh: ["gender"],
  tenNganh: ["major"],
  trinhDo: ["trinh_do_dt", "TRINH_DO_DT"],
  tenLuanVan: ["tenDeAn", "ten_de_an", "TEN_DE_AN"],
  gvHuongDan1: ["nguoi_huong_dan_1", "NGUOI_HUONG_DAN_1", "gvHuongDan"],
  gvHuongDan2: ["nguoi_huong_dan_2", "NGUOI_HUONG_DAN_2"],
  ngayQD: ["ngay_qd", "ngay_qd_luan_van_de_an", "NGAY_QD_LUAN_VAN_DE_AN"],
  trangThaiLv: ["trang_thai_luan_van_de_an", "TRANG_THAI_LUAN_VAN_DE_AN"],
  trangThai: ["status"],
  email: ["Email"],
  soDienThoai: ["dienThoai", "sdt"],
  diaChi: ["dia_chi_lien_he"],
  ngayHetHan: ["ngay_het_han_dt"],
  ngayChuyenTrangThai: ["NGAY_CHUYEN_TRANG_THAI"],
  soQDTN: ["SO_QDTN"],
  ngayQDTN: ["NGAY_QDTN"],
  chuanDauRaTA: ["CHUAN_DAU_RA_TA"],
  ngayCongNhanCDRTA: ["NGAY_CONG_NHAN_CDR_TA"],
};

function mapStudent(record: Record<string, unknown>): StudentItem {
  const student: StudentItem = {};
  for (const { key } of fields) {
    const snakeCase = key.replace(
      /[A-Z]/g,
      (letter) => "_" + letter.toLowerCase(),
    );
    const value =
      record[key] ??
      [snakeCase, snakeCase.toUpperCase(), ...(aliases[key] ?? [])]
        .map((alias) => record[alias])
        .find(
          (entry) =>
            entry != null && String(entry).trim() !== "" && entry !== "-",
        );
    const text = String(value ?? "").trim();
    const calendar = calendarFields.has(key) ? calendarValue(text) : "";
    const date =
      key.startsWith("ngay") && !calendarFields.has(key) && value != null
        ? parseVNStyleDate(value)
        : null;
    student[key] = calendar
      ? calendar.split("-").reverse().join("/")
      : date
        ? date.toLocaleDateString("vi-VN")
        : text;
  }
  student.khoaHoc = studentCohort(record);
  if (!student.email && student.maHocVien)
    student.email = `${student.maHocVien}@student.agu.edu.vn`;
  return student;
}

function statusKey(status: string) {
  return studentStatus({ trangThai: status });
}

function renderValue(student: StudentItem, key: string) {
  const value = student[key] || "—";
  return value;
}

export default function StudentManagementTable({
  mode = "students",
}: {
  mode?: "students" | "graduation" | "language";
}) {
  const columns =
    mode === "students"
      ? fields.filter(({ key }) => !detailOnlyFields.has(key))
      : fields.filter(({ key }) =>
          [
            "maHocVien",
            "hoTen",
            "lop",
            "tenNganh",
            "trangThai",
            ...(mode === "graduation"
              ? [...graduationKeys]
              : [...languageKeys]),
          ].includes(key),
        );
  const pageScope = studentPageScope(mode, fields);
  const pageTitle =
    mode === "graduation"
      ? "Quản lý tốt nghiệp"
      : mode === "language"
        ? "Chuẩn đầu ra ngoại ngữ"
        : "Quản lý học viên";
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedStudent, setSelectedStudent] = useState<StudentItem | null>(
    null,
  );

  const [currentPage, setCurrentPage] = useState<number>(1);
  const listScrollRef = useListPageScroll(currentPage, !loading);
  const pageSize = 20;
  const [searchTerm, setSearchTerm] = useState("");

  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [majorFilter, setMajorFilter] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [cohortFilter, setCohortFilter] = useState("");
  const [exporting, setExporting] = useState(false);
  const [outcomeFilter, setOutcomeFilter] = useState("");

  const [editing, setEditing] = useState<StudentItem | null>(null);
  const [admissionDate, setAdmissionDate] = useState("");
  useEffect(() => {
    setAdmissionDate(calendarValue(editing?.ngayNhapHoc || ""));
  }, [editing]);
  const [catalogs, setCatalogs] = useState<CatalogEntry[]>([]);
  const [selectedClass, setSelectedClass] = useState("");
  const [selectedMajorCode, setSelectedMajorCode] = useState("");
  const [saving, setSaving] = useState(false);
  const [serverReady, setServerReady] = useState(false);
  const [message, setMessage] = useState("");

  const loadStudents = useCallback(
    async (refreshCache = false) => {
      setLoading(true);
      try {
        const records: Record<string, unknown>[] = [];
        let totalPages = 1;
        for (let page = 1; page <= totalPages; page++) {
          const res = await fetch(`/api/students?limit=2000&page=${page}`, {
            cache: "no-store",
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const result = await res.json();
          const data = Array.isArray(result)
            ? result
            : (result?.data ?? result?.records);
          if (!Array.isArray(data))
            throw new Error("Dữ liệu học viên không hợp lệ");
          records.push(...data);
          totalPages = result?.pagination?.totalPages ?? 1;
        }
        if (mode === "students") {
          const catalogResponse = await fetch("/api/catalogs", {
            cache: "no-store",
          });
          if (!catalogResponse.ok)
            throw new Error("Không tải được danh mục đào tạo.");
          setCatalogs((await catalogResponse.json()).data);
        }
        setStudents(records.map(mapStudent));
        setServerReady(true);
        if (refreshCache) {
          try {
            DB.set("students", records);
          } catch {
            DB.remove("students");
          }
        }
      } catch (error) {
        console.error(error);
        setServerReady(false);
        setMessage("Không tải được danh sách từ máy chủ.");
        if (!refreshCache) setStudents(DB.get("students").map(mapStudent));
      } finally {
        setLoading(false);
      }
    },
    [mode],
  );

  useEffect(() => {
    void loadStudents();
  }, [loadStudents]);

  const classOptions = useMemo(
    () =>
      [
        ...new Set(
          catalogs.filter((row) => row.kind === "class").map((row) => row.code),
        ),
      ].sort((a, b) => a.localeCompare(b, "vi")),
    [catalogs],
  );
  const majorCatalog = useMemo(
    () =>
      new Map(
        catalogs
          .filter((row) => row.kind === "major")
          .map((row) => [row.code, row.name || row.code]),
      ),
    [catalogs],
  );

  function openEditor(student: StudentItem) {
    setMessage("");
    setSelectedClass(student.lop ?? "");
    setSelectedMajorCode(student.maNganh ?? "");
    setEditing(student);
  }

  async function mutateStudent(
    method: "POST" | "PUT" | "DELETE",
    student: StudentItem,
  ) {
    if (saving) return;
    setSaving(true);
    setMessage("");
    try {
      const url =
        method === "DELETE"
          ? `/api/students?id=${encodeURIComponent(student.maHocVien)}`
          : "/api/students";
      const res = await fetch(url, {
        method,
        ...(method === "DELETE"
          ? {}
          : {
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(student),
            }),
      });
      const result = await res.json();
      if (!res.ok || !result.success)
        throw new Error(result.error || "Không thể lưu thay đổi.");
      setEditing(null);
      setMessage(
        method === "DELETE"
          ? "Đã xóa học viên."
          : result.account
            ? `Đã thêm học viên và tạo tài khoản ${result.account.username}. Mật khẩu mặc định là mã học viên.`
            : mode === "language"
              ? "Đã cập nhật kết quả ngoại ngữ."
              : mode === "graduation"
                ? "Đã cập nhật thông tin tốt nghiệp."
                : "Đã lưu hồ sơ học viên.",
      );
      await loadStudents(true);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Không thể lưu thay đổi.",
      );
    } finally {
      setSaving(false);
    }
  }

  function saveStudent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const values = studentPageValues(
      mode,
      fields,
      Object.fromEntries(
        Array.from(new FormData(event.currentTarget), ([key, value]) => [
          key,
          String(value).trim(),
        ]),
      ),
    );
    if (mode === "students") {
      const majorName = majorCatalog.get(values.maNganh);
      if (!classOptions.includes(values.lop) || !majorName) {
        setMessage("Hãy chọn lớp và mã ngành có trong danh mục.");
        return;
      }
      values.tenNganh = majorName;
      const deadlines = trainingDeadlines(values.ngayNhapHoc);
      if (deadlines) Object.assign(values, deadlines, { thoiGianDaoTao: "24" });
      else if (editing.maHocVien) {
        for (const key of [
          "ngayDuKienTotNghiep",
          "ngayHetHan",
          "thoiGianDaoTao",
        ])
          delete values[key];
      }
    }
    if (!editing.maHocVien) {
      if (mode !== "students") return;
      void mutateStudent("POST", values);
      return;
    }
    const changes = Object.fromEntries(
      Object.entries(values).filter(
        ([key, value]) =>
          value !==
          (calendarFields.has(key)
            ? calendarValue(editing[key] ?? "")
            : (editing[key] ?? "")),
      ),
    );
    if (Object.keys(changes).length === 0) {
      setEditing(null);
      return;
    }
    void mutateStudent("PUT", { ...changes, maHocVien: editing.maHocVien });
  }

  function renderEditField(
    { key, label }: (typeof fields)[number],
    student: StudentItem,
  ) {
    if (key === "ngayNhapHoc")
      return (
        <label key={key}>
          {label}
          <input
            type="date"
            name={key}
            value={admissionDate}
            onChange={(event) => setAdmissionDate(event.target.value)}
            required={
              !student.maHocVien || !!trainingDeadlines(student.ngayNhapHoc)
            }
          />
        </label>
      );
    if (key === "ngayDuKienTotNghiep" || key === "ngayHetHan")
      return (
        <label key={key}>
          {label}
          <input
            type="date"
            name={key}
            value={trainingDeadlines(admissionDate)?.[key] || ""}
            readOnly
          />
          <small>
            Tự tính: ngày nhập học + {key === "ngayHetHan" ? 1460 : 730} ngày
          </small>
        </label>
      );
    if (key === "thoiGianDaoTao")
      return (
        <label key={key}>
          {label}
          <input name={key} value="24" readOnly />
        </label>
      );
    if (key === "loaiDeTai" || key === "mienBaoVe")
      return (
        <label key={key}>
          {label}
          <select name={key} defaultValue={student[key] || ""}>
            <option value="">Chưa cập nhật</option>
            {(key === "loaiDeTai"
              ? ["Luận văn", "Đề án"]
              : ["Có", "Không"]
            ).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      );
    if (key === "ghiChuCDRTA") {
      return (
        <label key={key} style={{ gridColumn: "1 / -1" }}>
          {label}
          <textarea
            name={key}
            defaultValue={student[key] || ""}
            maxLength={2000}
            rows={3}
          />
        </label>
      );
    }
    if (key === "trangThaiCDRTA") {
      return (
        <label key={key}>
          {label}
          <select name={key} defaultValue={student[key] || ""}>
            <option value="">Chưa cập nhật</option>
            <option>Chưa công nhận</option>
            <option>Đã công nhận</option>
          </select>
        </label>
      );
    }
    if (
      ["loaiChuongTrinh", "trinhDo", "khoaHoc", "hinhThucDaoTao"].includes(key)
    ) {
      const kind = {
        loaiChuongTrinh: "program",
        trinhDo: "level",
        khoaHoc: "cohort",
        hinhThucDaoTao: "study_mode",
      }[key];
      const choices = catalogs
        .filter((row) => row.kind === kind)
        .map((row) => row.code);
      return (
        <label key={key}>
          {label}
          <select name={key} required defaultValue={student[key] ?? ""}>
            <option value="">Chọn {label.toLocaleLowerCase("vi")}</option>
            {choices.map((choice) => (
              <option key={choice} value={choice}>
                {choice}
              </option>
            ))}
          </select>
        </label>
      );
    }
    if (key === "lop") {
      return (
        <label key={key}>
          {label}
          <select
            name={key}
            required
            value={selectedClass}
            onChange={(event) => {
              setSelectedClass(event.target.value);
              const majors = catalogs.filter(
                (row) =>
                  row.kind === "class" && row.code === event.target.value,
              );
              setSelectedMajorCode(
                majors.length === 1 ? majors[0].majorCode || "" : "",
              );
            }}
          >
            <option value="">Chọn lớp</option>
            {classOptions.map((className) => (
              <option key={className} value={className}>
                {className}
              </option>
            ))}
          </select>
        </label>
      );
    }
    if (key === "maNganh") {
      return (
        <label key={key}>
          {label}
          <select
            name={key}
            required
            value={selectedMajorCode}
            onChange={(event) => setSelectedMajorCode(event.target.value)}
          >
            <option value="">Chọn mã ngành</option>
            {[...majorCatalog.keys()]
              .filter(
                (code) =>
                  !selectedClass ||
                  catalogs.some(
                    (row) =>
                      row.kind === "class" &&
                      row.code === selectedClass &&
                      row.majorCode === code,
                  ),
              )
              .map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
          </select>
        </label>
      );
    }
    if (key === "tenNganh") {
      return (
        <label key={key}>
          {label}
          <input
            name={key}
            value={majorCatalog.get(selectedMajorCode) ?? ""}
            readOnly
          />
        </label>
      );
    }
    if (key === "gioiTinh")
      return (
        <label key={key}>
          {label}
          <select name={key} defaultValue={student[key] || ""} required>
            <option value="">Chọn giới tính</option>
            <option>Nam</option>
            <option>Nữ</option>
          </select>
        </label>
      );
    return (
      <label key={key}>
        {label}
        {key === "trangThai" ? (
          <select name={key} required defaultValue={student[key] ?? ""}>
            {statusChoices()}
          </select>
        ) : (
          <input
            name={key}
            type={
              calendarFields.has(key)
                ? "date"
                : ["thoiGianDaoTao", "namTuyenSinh"].includes(key)
                  ? "number"
                  : key === "email"
                    ? "email"
                    : key === "soDienThoai"
                      ? "tel"
                      : "text"
            }
            min={
              key === "thoiGianDaoTao"
                ? 1
                : key === "namTuyenSinh"
                  ? 1900
                  : undefined
            }
            max={
              key === "thoiGianDaoTao"
                ? 600
                : key === "namTuyenSinh"
                  ? 9999
                  : undefined
            }
            maxLength={key === "ghiChuCDRTA" ? 2000 : 255}
            defaultValue={
              calendarFields.has(key)
                ? calendarValue(student[key] ?? "")
                : (student[key] ?? "")
            }
            required={
              key === "maHocVien" ||
              key === "hoTen" ||
              (key === "email" && !student.maHocVien)
            }
            readOnly={key === "maHocVien" && Boolean(student.maHocVien)}
          />
        )}
        {calendarFields.has(key) && /^\d{4}$/.test(student[key] ?? "") && (
          <small className={styles.fieldNote}>
            Dữ liệu hiện tại chỉ có năm {student[key]}.
          </small>
        )}
      </label>
    );
  }

  const majors = useMemo(
    () => studentOptions(students, "tenNganh"),
    [students],
  );
  const studentsInMajor = useMemo(
    () =>
      majorFilter
        ? students.filter((student) => student.tenNganh.trim() === majorFilter)
        : students,
    [majorFilter, students],
  );
  const classes = useMemo(
    () => studentOptions(studentsInMajor, "lop"),
    [studentsInMajor],
  );
  const cohorts = [...new Set(students.map(studentCohort).filter(Boolean))]
    .sort()
    .reverse();
  const filteredData = filterStudents(students, {
    search: searchTerm,
    major: majorFilter,
    cohort: cohortFilter,
    classCode: classFilter,
    status: statusFilter,
    recognition: mode === "language" ? outcomeFilter : "",
    graduation: mode === "graduation" ? outcomeFilter : "",
  });
  async function exportStudents() {
    setExporting(true);
    try {
      const query = new URLSearchParams({
        entity: "students",
        view: mode,
        search: searchTerm,
        major: majorFilter,
        cohort: cohortFilter,
        class: classFilter,
        status: statusFilter,
        recognition: mode === "language" ? outcomeFilter : "",
        graduation: mode === "graduation" ? outcomeFilter : "",
      });
      const response = await fetch("/api/export?" + query);
      if (!response.ok)
        throw new Error(
          (await response.json()).error || "Không xuất được danh sách.",
        );
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = pageScope.filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Không xuất được danh sách.",
      );
    } finally {
      setExporting(false);
    }
  }
  const totalPages = Math.max(1, Math.ceil(filteredData.length / pageSize));
  const visiblePage = Math.min(currentPage, totalPages);
  const start = (visiblePage - 1) * pageSize;
  const pageStudents = filteredData.slice(start, start + pageSize);

  return (
    <section data-management-page className={styles.management}>
      <ManagementHeader title={pageTitle}>
        <div className={styles.actions}>
          <button
            type="button"
            data-variant="success"
            className={styles.uploadButton}
            disabled={exporting || !serverReady || !filteredData.length}
            onClick={() => void exportStudents()}
          >
            {exporting ? "Đang xuất..." : "Xuất Excel theo bộ lọc"}
          </button>
          {mode === "students" && (
            <button
              type="button"
              data-variant="primary"
              className={styles.addButton}
              disabled={loading || saving || !serverReady}
              onClick={() => {
                const matchingCodes = [...majorCatalog].filter(
                  ([, name]) => name === majorFilter,
                );
                openEditor({
                  lop: classFilter,
                  maNganh:
                    matchingCodes.length === 1 ? matchingCodes[0][0] : "",
                  trangThai: "Đang học",
                });
              }}
            >
              Thêm học viên
            </button>
          )}
        </div>
      </ManagementHeader>

      <div data-ui="filters" className={styles.scopeFilters}>
        {mode !== "students" && (
          <label>
            {mode === "language"
              ? "Kết quả công nhận"
              : "Quyết định tốt nghiệp"}
            <select
              value={outcomeFilter}
              onChange={(e) => {
                setOutcomeFilter(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="">Tất cả hồ sơ</option>
              {mode === "language" ? (
                <>
                  <option value="recognized">Đã công nhận</option>
                  <option value="pending">
                    Chưa công nhận / Chưa cập nhật
                  </option>
                </>
              ) : (
                <>
                  <option value="recorded">Đã ghi nhận quyết định</option>
                  <option value="pending">Chưa đủ thông tin quyết định</option>
                </>
              )}
            </select>
          </label>
        )}
        <label>
          Khóa đào tạo
          <select
            value={cohortFilter}
            onChange={(event) => {
              setCohortFilter(event.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="">Tất cả khóa</option>
            {cohorts.map((cohort) => (
              <option key={cohort}>{cohort}</option>
            ))}
          </select>
        </label>
        <input
          type="text"
          aria-label="Tìm học viên"
          placeholder="Tìm theo tên, mã học viên hoặc lớp"
          value={searchTerm}
          onChange={(event) => {
            setSearchTerm(event.target.value);
            setCurrentPage(1);
          }}
        />
        <select
          aria-label="Lọc theo trạng thái"
          value={statusFilter}
          onChange={(event) => {
            setStatusFilter(event.target.value);
            setCurrentPage(1);
          }}
        >
          <option value="ALL">Tất cả trạng thái</option>
          {statusOptions.map(({ key, label }) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <label>
          Ngành
          <select
            value={majorFilter}
            onChange={(event) => {
              setMajorFilter(event.target.value);
              setClassFilter("");
              setCurrentPage(1);
            }}
          >
            <option value="">Tất cả ngành</option>
            {majors.map((major) => (
              <option key={major}>{major}</option>
            ))}
          </select>
        </label>
        <label>
          Lớp
          <select
            value={classFilter}
            onChange={(event) => {
              setClassFilter(event.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="">Tất cả lớp</option>
            {classes.map((className) => (
              <option key={className}>{className}</option>
            ))}
          </select>
        </label>
        {!loading && (
          <p role="status">
            {filteredData.length} / {students.length} học viên
          </p>
        )}
      </div>

      <div
        ref={listScrollRef} data-list-scroll className={styles.sheet}
        tabIndex={0}
        role="region"
        aria-label="Bảng danh sách học viên"
      >
        <table data-grid="excel" className={"excel-grid " + styles.table}>
          <thead>
            <tr>
              <th scope="col">STT</th>
              {columns.map(({ key, label }) => (
                <th scope="col" key={key}>
                  {label}
                </th>
              ))}
              <th scope="col" className={styles.actionHeading}>
                Thao tác
              </th>
            </tr>
          </thead>
          <tbody>
            {pageStudents.map((student, index) => (
              <tr key={start + index}>
                <td>{start + index + 1}</td>
                {columns.map(({ key }) => (
                  <td key={key}>{renderValue(student, key)}</td>
                ))}
                <td className={styles.actionCell}>
                  <div className={styles.rowActions}>
                    <button
                      type="button"
                      data-variant="info"
                      className={styles.detailButton}
                      onClick={() => setSelectedStudent(student)}
                    >
                      Chi tiết
                    </button>
                    <button
                      type="button"
                      data-variant="warning"
                      className={styles.editButton}
                      disabled={!student.maHocVien || saving || !serverReady}
                      onClick={() => {
                        openEditor(student);
                      }}
                    >
                      {pageScope.editLabel}
                    </button>
                    {mode === "students" && (
                      <button
                        type="button"
                        data-variant="danger"
                        className={styles.deleteButton}
                        disabled={!student.maHocVien || saving || !serverReady}
                        onClick={() => {
                          if (
                            window.confirm(
                              `Xóa học viên ${student.hoTen} (${student.maHocVien})?`,
                            )
                          ) {
                            void mutateStudent("DELETE", student);
                          }
                        }}
                      >
                        Xóa
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {pageStudents.length === 0 && (
              <tr>
                <td colSpan={columns.length + 2} role="status">
                  {loading
                    ? "Đang tải danh sách học viên..."
                    : "Không tìm thấy học viên phù hợp."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <footer data-ui="pagination" className={styles.pagination}>
        <span>
          Trang {visiblePage} / {totalPages}
        </span>
        <button
          type="button"
          disabled={visiblePage <= 1}
          onClick={() => setCurrentPage(visiblePage - 1)}
        >
          Trang trước
        </button>
        <button
          type="button"
          disabled={visiblePage >= totalPages}
          onClick={() => setCurrentPage(visiblePage + 1)}
        >
          Trang sau
        </button>
      </footer>

      {editing && (
        <div className={styles.backdrop}>
          <form
            className={styles.details}
            role="dialog"
            aria-modal="true"
            aria-labelledby="student-edit-title"
            onSubmit={saveStudent}
          >
            <header className={styles.toolbar}>
              <h2 id="student-edit-title">
                {editing.maHocVien ? pageScope.editLabel : "Thêm học viên"}
              </h2>
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setEditing(null);
                  setMessage("");
                }}
              >
                Đóng
              </button>
            </header>
            {!editing.maHocVien && (
              <p className={styles.fieldNote}>
                Tài khoản được tạo tự động bằng email; mật khẩu mặc định là mã
                học viên.
              </p>
            )}
            {mode !== "students" && (
              <p className={styles.fieldNote}>
                {editing.maHocVien} · {editing.hoTen} · {editing.lop}
              </p>
            )}
            <div className={styles.editFields}>
              {pageScope.editFields.map((field) =>
                renderEditField(field, editing),
              )}
            </div>
            {message && <p role="alert">{message}</p>}
            <footer data-ui="pagination" className={styles.pagination}>
              <button
                type="submit"
                data-variant="primary"
                className={styles.addButton}
                disabled={saving}
              >
                {saving
                  ? "Đang lưu..."
                  : mode === "language"
                    ? "Lưu kết quả ngoại ngữ"
                    : mode === "graduation"
                      ? "Lưu thông tin tốt nghiệp"
                      : "Lưu hồ sơ"}
              </button>
            </footer>
          </form>
        </div>
      )}

      {selectedStudent && (
        <div className={styles.backdrop}>
          <section
            className={styles.details}
            role="dialog"
            aria-modal="true"
            aria-labelledby="student-details-title"
          >
            <header className={styles.toolbar}>
              <h2 id="student-details-title">{pageScope.detailLabel}</h2>
              <div className={styles.actions}>
                <button
                  type="button"
                  data-variant="warning"
                  className={styles.editButton}
                  disabled={
                    !selectedStudent.maHocVien || saving || !serverReady
                  }
                  onClick={() => {
                    openEditor(selectedStudent);
                    setSelectedStudent(null);
                  }}
                >
                  {pageScope.editLabel}
                </button>
                <button type="button" onClick={() => setSelectedStudent(null)}>
                  Đóng
                </button>
              </div>
            </header>
            <dl>
              {pageScope.detailFields.map(({ key, label }) => (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>{renderValue(selectedStudent, key)}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      )}
    </section>
  );
}

function studentOptions(
  students: StudentItem[],
  field: "tenNganh" | "lop" | "loaiChuongTrinh" | "trinhDo",
) {
  const options = new Set(
    students.map((student) => student[field].trim()).filter(Boolean),
  );
  return [...options].sort((a, b) =>
    a.localeCompare(b, "vi", { numeric: true }),
  );
}
