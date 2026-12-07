"use client";

import { useState } from "react";
import {
  statuses,
  type DocumentFormGroup,
} from "../../../shared/student-documents.cjs";
import { useListPageScroll } from "../../lib/use-list-page-scroll";
import type { DocumentRecord } from "./StudentDocuments";
import styles from "./DocumentArchiveBrowser.module.css";

export function DocumentTypePicker({
  groups,
  onSelect,
}: {
  groups: DocumentFormGroup[];
  onSelect: (key: string) => void;
}) {
  const [query, setQuery] = useState("");
  const visible = groups.filter((group) =>
    group.name
      .toLocaleLowerCase("vi")
      .includes(query.trim().toLocaleLowerCase("vi")),
  );
  return (
    <section aria-label="Chọn loại hồ sơ để quản lý">
      <h2>Chọn loại hồ sơ / biểu mẫu</h2>
      <p>Mỗi biểu mẫu có danh sách học viên và lịch sử lượt nộp riêng.</p>
      <input
        className={styles.search}
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Tìm loại hồ sơ hoặc biểu mẫu…"
        aria-label="Tìm loại hồ sơ hoặc biểu mẫu"
      />
      <div className={styles.types}>
        {visible.map((group) => (
          <button
            key={group.key}
            type="button"
            className={styles.typeCard}
            onClick={() => onSelect(group.key)}
          >
            <strong>{group.name}</strong>
            <span>
              {group.studentCount} học viên · {group.total} lượt nộp
            </span>
            <small>
              {group.pending} chờ xử lý · {group.supplement} chờ bổ sung ·{" "}
              {group.processed} đã xử lý
            </small>
            {!group.active && (
              <small>Biểu mẫu tạm ngừng · vẫn tra cứu được hồ sơ cũ</small>
            )}
          </button>
        ))}
      </div>
      {!visible.length && (
        <p className={styles.empty}>
          {groups.length
            ? "Không tìm thấy biểu mẫu phù hợp."
            : "Chưa có hồ sơ được nộp để tiếp nhận và lưu trữ."}
        </p>
      )}
    </section>
  );
}

export function SubmittedDocumentList({
  rows,
  page,
  busy,
  onOpen,
}: {
  rows: DocumentRecord[];
  page: number;
  busy: boolean;
  onOpen: (row: DocumentRecord) => void;
}) {
  const listRef = useListPageScroll(page);
  return (
    <section aria-label="Danh sách học viên đã nộp theo biểu mẫu">
      <h2>Danh sách học viên đã nộp</h2>
      <p>
        {new Set(rows.map((row) => row.maHocVien)).size} học viên ·{" "}
        {rows.length} lượt nộp. Mỗi dòng là một lượt nộp, không thay thế lịch sử
        cũ.
      </p>
      <div
        className={styles.scroll}
        ref={listRef}
        data-list-scroll
        role="region"
        aria-label="Danh sách lượt nộp hồ sơ"
        tabIndex={0}
      >
        <table data-grid="excel" className="excel-grid">
          <thead>
            <tr>
              <th>STT</th>
              <th>Mã học viên</th>
              <th>Họ và tên</th>
              <th>Lớp</th>
              <th>Khóa</th>
              <th>Ngày nộp</th>
              <th>Phiên bản</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice((page - 1) * 10, page * 10).map((row, index) => (
              <tr key={row.id}>
                <td>{(page - 1) * 10 + index + 1}</td>
                <td>{row.maHocVien}</td>
                <td>{row.hoTen}</td>
                <td>{row.lop || "Chưa cập nhật"}</td>
                <td>{row.khoaHoc || "Chưa cập nhật"}</td>
                <td>
                  {new Date(row.createdAt).toLocaleString("vi-VN", {
                    timeZone: "Asia/Ho_Chi_Minh",
                  })}
                </td>
                <td>{row.formVersion || "Hồ sơ cũ"}</td>
                <td>{statuses[row.status] || row.status}</td>
                <td>
                  <button
                    type="button"
                    data-variant="info"
                    disabled={busy}
                    onClick={() => onOpen(row)}
                  >
                    {row.status === "submitted"
                      ? "Xem và xét duyệt"
                      : "Xem hồ sơ"}
                  </button>
                </td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={9}>Không có lượt nộp phù hợp với bộ lọc.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function DocumentReviewFilters({
  search,
  from,
  to,
  cohort,
  classCode,
  cohorts,
  classes,
  stage,
  counts,
  onChange,
}: {
  search: string;
  from: string;
  to: string;
  cohort: string;
  classCode: string;
  cohorts: string[];
  classes: string[];
  stage: string;
  counts: Record<string, number>;
  onChange: (
    key: "search" | "from" | "to" | "cohort" | "classCode" | "stage",
    value: string,
  ) => void;
}) {
  return (
    <div className={styles.filters}>
      <nav className={styles.stages} aria-label="Nhóm xử lý hồ sơ">
        {[
          ["all", "Tất cả"],
          ["pending", "Chờ xử lý"],
          ["supplement", "Chờ bổ sung"],
          ["processed", "Đã xử lý"],
        ].map(([key, label]) => (
          <button
            type="button"
            key={key}
            aria-pressed={stage === key}
            onClick={() => onChange("stage", key)}
          >
            {label} ({counts[key] || 0})
          </button>
        ))}
      </nav>
      <input
        type="search"
        value={search}
        onChange={(event) => onChange("search", event.target.value)}
        aria-label="Tìm học viên đã nộp"
        placeholder="Tìm tên, mã học viên hoặc số hiệu hồ sơ…"
      />
      <details>
        <summary>Lọc nâng cao</summary>
        <div className={styles.advanced}>
          <label>
            Khóa
            <select
              value={cohort}
              onChange={(event) => onChange("cohort", event.target.value)}
            >
              <option value="">Tất cả khóa</option>
              {cohorts.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label>
            Lớp
            <select
              value={classCode}
              onChange={(event) => onChange("classCode", event.target.value)}
            >
              <option value="">Tất cả lớp</option>
              {classes.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label>
            Từ ngày nộp
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(event) => onChange("from", event.target.value)}
            />
          </label>
          <label>
            Đến ngày nộp
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(event) => onChange("to", event.target.value)}
            />
          </label>
        </div>
      </details>
    </div>
  );
}
