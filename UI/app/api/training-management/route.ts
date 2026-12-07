import {NextResponse} from "next/server";
import {requireStudentManager} from "../../../lib/student-manager";
import {getStore} from "../../../lib/store";
const retired = () => NextResponse.json({message:"Quản lý chỉ tiêu tuyển sinh, thống kê đội ngũ và chỉnh sửa phân loại TT74 đã được gỡ khỏi phạm vi quản lý đào tạo thạc sĩ."},{status:410});
export async function GET(req:Request){
 const denied=await requireStudentManager(req);if(denied)return denied;
 // Historical teacher metadata still resolves against the saved, read-only reference.
 if(new URL(req.url).searchParams.get("type")!=="classification")return retired();
 try{return NextResponse.json({success:true,data:getStore().classifications});}
 catch{return NextResponse.json({message:"Không tải được danh mục tham chiếu."},{status:500});}
}
async function removed(req:Request){const denied=await requireStudentManager(req);return denied||retired();}
export const POST=removed,PUT=removed,DELETE=removed;
