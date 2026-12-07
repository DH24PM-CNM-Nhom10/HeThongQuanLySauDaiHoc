import {
  studentPageScope,
  type StudentPageMode,
} from "../../../lib/student-page-scope";
import { displayFormValue } from "../../../../shared/document-forms.cjs";
import { managedDocuments } from "../../../../shared/managed-student-documents.cjs";
import {
  kinds,
  statuses,
  validateDocumentDates,
} from "../../../../shared/student-documents.cjs";
import { isMasterStudent } from "../../../../shared/masters-scope.cjs";
import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { getStore } from "../../../lib/store";
import { ENTITY_SCHEMAS } from "../../../lib/schemas";
import { requireStudentManager } from "../../../lib/student-manager";
import { studentCohort } from "../../../../shared/student-profile.cjs";
import { filterStudents } from "../../../../shared/student-profile.cjs";

export async function GET(req: NextRequest) {
  const requestedEntity = req.nextUrl.searchParams.get("entity");
  const denied = await requireStudentManager(req);
  if (denied) return denied;
  try {
    const memoryStore = getStore();
    const { searchParams } = new URL(req.url);
    const entityKey = searchParams.get("entity");

    if (entityKey === "studentDocuments") {
      const filters = Object.fromEntries(
        ["from", "to", "search", "kind", "status", "student", "form", "stage", "classCode", "cohort"].map((key) => [
          key,
          searchParams.get(key) || "",
        ]),
      );
      const invalid = validateDocumentDates(filters);
      if (invalid)
        return NextResponse.json({ error: invalid }, { status: 400 });
      const documents = managedDocuments(memoryStore, filters);
      if (!documents.length)
        return NextResponse.json(
          {
            error:
              "Không có hồ sơ được nộp trong khoảng thời gian và bộ lọc đã chọn.",
          },
          { status: 404 },
        );
      const rows = documents.map((row, index) => {
        const student =
          memoryStore.students.find(
            (s) =>
              String(s.maHocVien || s.ma_hoc_vien || s.MA_HOC_VIEN) ===
              row.maHocVien,
          ) || {};
        return {
          STT: index + 1,
          "Mã tiếp nhận": row.id,
          "Mã học viên": row.maHocVien,
          "Họ tên": row.hoTen,
          Lớp: row.lop ?? student.lop ?? "",
          Ngành: row.tenNganh ?? student.tenNganh ?? "",
          Khóa: row.khoaHoc ?? studentCohort(student),
          "Loại hồ sơ": kinds[row.kind] || row.kind,
          "Tên hồ sơ": row.title,
          "Số hiệu": row.serial || "",
          "Đơn vị cấp": row.issuer || "",
          "Ngày cấp": row.issuedAt || "",
          "Thời điểm nộp (Việt Nam)": new Date(row.createdAt).toLocaleString(
            "vi-VN",
            { timeZone: "Asia/Ho_Chi_Minh", hour12: false },
          ),
          "Tệp đính kèm": row.fileName,
          "Trạng thái": statuses[row.status] || row.status,
          "Người xét duyệt": row.reviewedBy || "",
          "Ý kiến xử lý": row.reviewReason || "",
          "Biểu mẫu": row.formSnapshot?.name || kinds[row.kind] || row.kind,
          "Phiên bản biểu mẫu": row.formVersion || "Hồ sơ cũ",
          ...Object.fromEntries(
            (row.formSnapshot?.fields || [])
              .filter((field: any) => !field.hidden)
              .map((field: any) => [
                `${row.formSnapshot.name} — ${field.label}`,
                displayFormValue(field, row.formValues?.[field.key]),
              ]),
          ),
        };
      });
      const workbook = XLSX.utils.book_new(),
        sheet = XLSX.utils.json_to_sheet(rows);
      sheet["!cols"] = Object.keys(rows[0]).map((label) => ({
        wch: label === "Tên hồ sơ" ? 40 : 24,
      }));
      XLSX.utils.book_append_sheet(workbook, sheet, "Ho so tiep nhan");
      return new NextResponse(
        XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }),
        {
          headers: {
            "Content-Type":
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "Content-Disposition": `attachment; filename="ho_so_tiep_nhan_${filters.from || "all"}_${filters.to || "all"}.xlsx"`,
            "Cache-Control": "private, no-store",
          },
        },
      );
    }
    if (!entityKey || !ENTITY_SCHEMAS[entityKey]) {
      return NextResponse.json(
        {
          success: false,
          error: "Thực thể không hợp lệ hoặc thiếu tham số 'entity'",
        },
        { status: 400 },
      );
    }

    const schema = ENTITY_SCHEMAS[entityKey];
    const view = searchParams.get("view");
    if (
      entityKey === "students" &&
      view &&
      !["students", "graduation", "language"].includes(view)
    )
      return NextResponse.json(
        { error: "Chức năng xuất không hợp lệ." },
        { status: 400 },
      );
    const exportFields =
      entityKey === "students" && view
        ? studentPageScope(view as StudentPageMode, schema.fields).detailFields
        : schema.fields;
    const rawData =
      entityKey === "students"
        ? filterStudents(memoryStore.students.filter(isMasterStudent), {
            search: searchParams.get("search") || "",
            major: searchParams.get("major") || "",
            cohort: searchParams.get("cohort") || "",
            classCode: searchParams.get("class") || "",
            status: searchParams.get("status") || "",
            recognition: searchParams.get("recognition") || "",
            graduation: searchParams.get("graduation") || "",
          })
        : memoryStore[entityKey] || [];

    if (rawData.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: "Không có dữ liệu trong hệ thống để xuất file",
        },
        { status: 404 },
      );
    }

    // 1. Chuyển đổi key dữ liệu thành nhãn tiếng Việt theo Schema
    const formattedData = rawData.map((item) => {
      const row: Record<string, any> = {};
      exportFields.forEach((field) => {
        row[field.label] =
          entityKey === "students" && field.key === "khoaHoc"
            ? studentCohort(item)
            : (item[field.key] ?? "");
      });
      return row;
    });

    // 2. Tạo Worksheet & Workbook bằng thư viện XLSX
    const worksheet = XLSX.utils.json_to_sheet(formattedData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      schema.label || "Danh sách",
    );

    // 3. Xuất file dạng Buffer
    const excelBuffer = XLSX.write(workbook, {
      type: "buffer",
      bookType: "xlsx",
    });

    const filename = `danh_sach_${entityKey}_${Date.now()}.xlsx`;

    // 4. Trả về Response stream file .xlsx
    return new NextResponse(excelBuffer, {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      {
        success: false,
        error: "Lỗi hệ thống khi xuất file Excel",
        details: error.message,
      },
      { status: 500 },
    );
  }
}
