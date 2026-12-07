"use client";

import { useEffect, useState } from "react";
import styles from "./NoticeAttachmentPreview.module.css";

type Block = { text: string } | { rows: string[][] };
type Preview = {
  name: string;
  blocks: Block[];
  sheets?: { name: string; rows: string[][] }[];
};

export default function NoticeAttachmentPreview({ id }: { id: string }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [sheet, setSheet] = useState(0);
  const [error, setError] = useState("");
  const url = "/api/thong-bao/files/" + encodeURIComponent(id);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setPreview(null);
      setError("");
      setSheet(0);
      const response = await fetch(url + "?raw=1", {
        signal: controller.signal,
        cache: "no-store",
      });
      if (!response.ok)
        throw new Error(
          response.status === 404
            ? "Không tìm thấy tệp hoặc bạn không có quyền xem."
            : "Không mở được tệp. Hãy thử lại sau.",
        );
      const disposition = response.headers.get("content-disposition") || "";
      const name = decodeURIComponent(
        disposition.split("filename*=UTF-8''")[1] || "Tệp đính kèm",
      );
      const bytes = await response.arrayBuffer();
      const XLSX = await import("xlsx");
      let result: Preview;
      if (response.headers.get("content-type")?.includes("spreadsheetml")) {
        const book = XLSX.read(bytes, { type: "array", sheetRows: 2001 });
        result = {
          name,
          blocks: [],
          sheets: book.SheetNames.map((name) => ({
            name,
            rows: XLSX.utils
              .sheet_to_json<string[]>(book.Sheets[name], {
                header: 1,
                defval: "",
                raw: false,
              })
              .map((row) => row.map(String)),
          })),
        };
      } else if (
        response.headers.get("content-type")?.includes("wordprocessingml")
      ) {
        const zip = XLSX.CFB.read(new Uint8Array(bytes), { type: "array" });
        const entry = XLSX.CFB.find(zip, "/word/document.xml");
        if (!entry) throw new Error("Tệp Word không có nội dung hợp lệ.");
        const document = new DOMParser().parseFromString(
          new TextDecoder().decode(new Uint8Array(entry.content)),
          "application/xml",
        );
        if (document.getElementsByTagName("parsererror").length)
          throw new Error("Không đọc được nội dung Word.");
        const namespace =
          "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
        const body = document.getElementsByTagNameNS(namespace, "body")[0];
        if (!body) throw new Error("Tệp Word không có nội dung hợp lệ.");
        const text = (node: Element): string =>
          Array.from(node.childNodes)
            .map((child) => {
              if (child.nodeType !== 1) return "";
              const element = child as Element;
              if (element.localName === "t") return element.textContent || "";
              if (element.localName === "tab") return "\t";
              if (["br", "cr"].includes(element.localName)) return "\n";
              return text(element) + (element.localName === "p" ? "\n" : "");
            })
            .join("");
        result = {
          name,
          blocks: Array.from(body.children).flatMap((node): Block[] => {
            if (node.localName === "tbl")
              return [
                {
                  rows: Array.from(node.children)
                    .filter((row) => row.localName === "tr")
                    .map((row) =>
                      Array.from(row.children)
                        .filter((cell) => cell.localName === "tc")
                        .map((cell) => text(cell).trimEnd()),
                    ),
                },
              ];
            if (node.localName === "p") return [{ text: text(node) }];
            return [];
          }),
        };
      } else {
        window.location.replace(url);
        return;
      }
      if (!controller.signal.aborted) setPreview(result);
    }
    void load().catch((reason) => {
      if (!controller.signal.aborted)
        setError(
          reason instanceof Error ? reason.message : "Không mở được tệp.",
        );
    });
    return () => controller.abort();
  }, [url]);

  const table = (rows: string[][]) => (
    <div className={styles.scroll}>
      <table>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1>{preview?.name || "Xem tệp đính kèm"}</h1>
        <a href={url + "?download=1"}>Tải tệp</a>
      </header>
      {error ? (
        <p role="alert">{error}</p>
      ) : !preview ? (
        <p role="status">Đang mở tệp...</p>
      ) : (
        <>
          <p className={styles.note}>
            Bản xem nội dung. Định dạng trình bày có thể khác tệp gốc.
          </p>
          {preview.sheets ? (
            <>
              <nav className={styles.sheets} aria-label="Trang tính">
                {preview.sheets.map((item, index) => (
                  <button
                    key={item.name}
                    type="button"
                    aria-pressed={sheet === index}
                    onClick={() => setSheet(index)}
                  >
                    {item.name}
                  </button>
                ))}
              </nav>
              {preview.sheets[sheet] &&
                table(preview.sheets[sheet].rows.slice(0, 2000))}
              {(preview.sheets[sheet]?.rows.length || 0) > 2000 && (
                <p>Đang hiển thị 2.000 dòng đầu. Tải tệp để xem đầy đủ.</p>
              )}
            </>
          ) : (
            <article className={styles.document}>
              {preview.blocks.map((block, index) =>
                "text" in block ? (
                  <p key={index}>{block.text || "\u00a0"}</p>
                ) : (
                  <div key={index}>{table(block.rows)}</div>
                ),
              )}
            </article>
          )}
        </>
      )}
    </main>
  );
}
