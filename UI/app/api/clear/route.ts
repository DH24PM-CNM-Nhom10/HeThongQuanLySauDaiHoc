import {NextRequest,NextResponse} from 'next/server';
import {requireAdmin} from '../../../lib/admin-api';
export async function POST(req:NextRequest){const denied=requireAdmin(req);if(denied)return denied;return NextResponse.json({message:'Chức năng xóa/đặt lại toàn bộ dữ liệu đào tạo đã ngừng sử dụng. Dữ liệu nghiệp vụ do Phòng đào tạo quản lý.'},{status:410});}
