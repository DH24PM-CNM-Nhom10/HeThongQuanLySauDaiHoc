import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import {
  StudentDocumentsService,
  type DocumentUpload,
} from './student-documents.service';
@Controller('api/student-documents')
export class StudentDocumentsController {
  constructor(private readonly documents: StudentDocumentsService) {}
  @Get() list(@Req() req: Request, @Query() query: Record<string, string>) {
    return this.documents.list(req, query.student, query);
  }
  @Get('archive/check') checkArchive(@Req() req: Request, @Query() query: Record<string,string>) {
    const plan = this.documents.archive(req,query);
    return {success:true,total:plan.files.length};
  }
  @Get('archive') async archive(@Req() req: Request, @Query() query: Record<string, string>, @Res() res: Response) {
    const plan = this.documents.archive(req, query);
    const { ZipArchive } = await import('archiver');
    const archive = new ZipArchive({ zlib: { level: 1 } });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="bo_ho_so_' + String(query.form).replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,100) + '.zip"');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    archive.on('warning', () => { archive.abort(); res.destroy(new Error('Không thể hoàn tất bộ hồ sơ.')); });
    archive.on('error', () => res.destroy(new Error('Không thể hoàn tất bộ hồ sơ.')));
    res.on('close', () => { if (!res.writableFinished) archive.abort(); });
    archive.pipe(res);
    archive.append(plan.csv, {name: 'danh_sach.csv'});
    archive.append(plan.manifest, {name: 'thong_tin_bo_ho_so.json'});
    for (const file of plan.files) {
      const entry: import('archiver').ZipEntryData = {name:file.name,store:true};
      archive.file(file.source,entry);
    }
    await archive.finalize();
  }
  @Get('forms') forms(@Req() req: Request) {
    return this.documents.forms(req);
  }
  @Post('forms') createForm(@Req() req: Request, @Body() body: Record<string, unknown>) {
    return this.documents.saveForm(req, body);
  }
  @Patch('forms/:id') updateForm(@Req() req: Request, @Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.documents.saveForm(req, body, id);
  }
  @Patch('forms/:id/status') setFormStatus(@Req() req: Request, @Param('id') id: string, @Body() body: { baseVersion?: unknown; active?: unknown }) {
    return this.documents.setFormActive(req, id, body?.baseVersion, body?.active);
  }
  @Delete('forms/:id') deactivateForm(@Req() req: Request, @Param('id') id: string, @Body() body: { baseVersion?: unknown }) {
    return this.documents.deactivateForm(req, id, body?.baseVersion);
  }
  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 12 },
    }),
  )
  upload(
    @Req() req: Request,
    @Body() body: Record<string, unknown>,
    @UploadedFile() file?: DocumentUpload,
  ) {
    return this.documents.upload(req, body, file);
  }
  @Patch(':id') review(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: { status?: unknown; reason?: unknown; revision?: unknown },
  ) {
    return this.documents.review(req, id, body);
  }
  @Delete(':id') remove(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: { revision?: unknown },
  ) {
    return this.documents.remove(req, id, body?.revision);
  }
  @Get(':id/file') download(
    @Req() req: Request,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const file = this.documents.file(req, id);
    res.setHeader('Content-Type', file.mime);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Disposition',
      (req.query.download === '1' ? "attachment" : "inline") + "; filename*=UTF-8''" + encodeURIComponent(file.name),
    );
    res.send(file.buffer);
  }
}
