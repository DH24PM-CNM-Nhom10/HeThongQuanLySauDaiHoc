"use client";

import { useEffect, useRef, useState } from "react";
import catalog from "../../data/agu_training_programmes.json";
import documentIndex from "../../data/agu_programme_documents.json";
import styles from "./TrainingProgrammes.module.css";

export default function TrainingProgrammes() {
  const [selected, setSelected] = useState<{
    name: string;
    code: string;
    mode: string;
    url: string;
  } | null>(null);
  const viewer = useRef<HTMLElement>(null);
  const documents: Record<
    string,
    { available: boolean; path: string; format: string }
  > = documentIndex;
  const documentFor = (url: string) => documents[url.split("/").pop() || ""];
  const selectedDocument = selected ? documentFor(selected.url) : null;
  useEffect(() => {
    if (selected)
      viewer.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [selected]);
  const [search, setSearch] = useState("");
  const [institution, setInstitution] = useState("agu");
  const [majorId, setMajorId] = useState("");
  const normalize = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .toLowerCase();
  const rows = catalog.majors.filter(
    (m) =>
      (!majorId || String(m.id) === majorId) &&
      (institution === "all" ||
        (m.institution === "Trường Đại học An Giang") ===
          (institution === "agu")) &&
      normalize(
        `${m.name} ${m.institution} ${m.programmes.map((p) => p.code + " " + p.name).join(" ")}`,
      ).includes(normalize(search)),
  );

  return (
    <div className={styles.programmes} aria-label="Chương trình đào tạo thạc sĩ">
      <div className={styles.filters}>
        <label>
          Tìm kiếm
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tên ngành, mã ngành hoặc khóa đào tạo"
          />
        </label>
        <label>
          Trường đào tạo
          <select
            value={institution}
            onChange={(e) => setInstitution(e.target.value)}
          >
            <option value="agu">Trường Đại học An Giang</option>
            <option value="other">Các trường khác trong danh mục</option>
            <option value="all">Tất cả trường</option>
          </select>
        </label>
        <label>
          Ngành / chương trình
          <select value={majorId} onChange={(e) => setMajorId(e.target.value)}>
            <option value="">Tất cả ngành và chương trình</option>
            {catalog.majors.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} — {m.institution}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className={styles.note}>
        {rows.length} mục phù hợp · Đối chiếu nguồn ngày 27/11/2026. Chương
        trình liên thông được trình bày riêng; chọn đúng phiên bản áp dụng cho
        khóa học.
      </p>
      <ol
        className={styles.majorList}
        aria-label="Danh sách chương trình đào tạo"
      >
        {rows.map((major, index) => (
          <li key={major.id} className={styles.majorItem}>
            <article aria-labelledby={`major-${major.id}`}>
              <header className={styles.majorHeading}>
                <span className={styles.number}>
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div>
                  <h2 id={`major-${major.id}`}>{major.name}</h2>
                  <p>{major.institution}</p>
                  {[19, 20].includes(major.id) && (
                    <span className={styles.tag}>
                      Liên thông đại học – thạc sĩ
                    </span>
                  )}
                </div>
                <span className={styles.versionCount}>
                  {major.programmes.length} phiên bản
                </span>
              </header>
              {major.programmes.length ? (
                <ul className={styles.programmeList}>
                  {major.programmes.map((programme) => (
                    <li key={programme.url}>
                      <div>
                        <h3>{programme.name}</h3>
                        <p>
                          <span>Mã: {programme.code}</span>
                          <span>{programme.mode}</span>
                        </p>
                      </div>
                      {documentFor(programme.url)?.available ? (
                        <button
                          type="button"
                          className={styles.viewButton}
                          aria-controls="programme-document"
                          onClick={() => setSelected(programme)}
                        >
                          Xem nội dung
                        </button>
                      ) : (
                        <span className={styles.unavailable}>
                          Chưa có nội dung tài liệu được công bố.
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={styles.emptyProgrammes}>
                  Chưa có phiên bản trong danh sách nguồn.
                </p>
              )}
            </article>
          </li>
        ))}
      </ol>
      {!rows.length && (
        <p className={styles.empty} role="status">
          Không có chương trình phù hợp bộ lọc.
        </p>
      )}
      {selected && selectedDocument?.available && (
        <section
          id="programme-document"
          ref={viewer}
          className={styles.viewer}
          aria-label={`Nội dung ${selected.name}`}
        >
          <header>
            <div>
              <h2>{selected.name}</h2>
              <p>
                Mã: {selected.code} · {selected.mode}
              </p>
            </div>
            <button
              type="button"
              className={styles.viewButton}
              onClick={() => {
                setSelected(null);
              }}
            >
              Đóng nội dung
            </button>
          </header>
          <iframe
            key={selectedDocument.path}
            src={selectedDocument.path}
            title={`Tài liệu chương trình ${selected.name}`}
            {...(selectedDocument.format === "html" ? { sandbox: "" } : {})}
          />
          {selectedDocument.format === "pdf" && (
            <p className={styles.note}>
              Nếu trình duyệt chưa hiển thị PDF,{" "}
              <a href={selectedDocument.path} download>
                Tải tài liệu
              </a>{" "}
              để xem.
            </p>
          )}
        </section>
      )}
      <p className={styles.note}>
        Trang này phục vụ tra cứu chương trình đào tạo; quy chế GPA và cấu hình
        chương trình được quản lý tại hệ thống riêng.
      </p>
    </div>
  );
}
