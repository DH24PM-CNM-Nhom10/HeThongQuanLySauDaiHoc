import {NextRequest,NextResponse} from 'next/server';
export const dynamic='force-dynamic';
export async function GET(req:NextRequest,ctx:{params:Promise<{parts?:string[]}>}){
  const {parts=[]}=await ctx.params;if(parts.length!==1||!['overview','history'].includes(parts[0]))return NextResponse.json({message:'Không tìm thấy chức năng.'},{status:404});
  try{const base=(process.env.NEST_API_URL||'http://127.0.0.1:3001').replace(/\/$/,'');const response=await fetch(`${base}/api/system-management/${parts[0]}${req.nextUrl.search}`,{headers:{cookie:req.headers.get('cookie')||''},cache:'no-store'});return new NextResponse(await response.text(),{status:response.status,headers:{'content-type':'application/json','cache-control':'private, no-store'}});}catch{return NextResponse.json({message:'Không kết nối được máy chủ hệ thống.'},{status:502});}
}
