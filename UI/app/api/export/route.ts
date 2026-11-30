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
      schema.fields.forEach((field) => {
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
