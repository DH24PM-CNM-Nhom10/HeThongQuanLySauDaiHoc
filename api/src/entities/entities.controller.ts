import { Controller, Get, Post, Put, Delete, Param, Body, Query, Logger, BadRequestException, UseGuards } from '@nestjs/common';
import { TrainingOfficeGuard } from '../common/training-office.guard';
import { EntitiesService } from './entities.service';

@Controller('api')
@UseGuards(TrainingOfficeGuard)
export class EntitiesController {
  private readonly logger = new Logger(EntitiesController.name);

  constructor(private readonly entitiesService: EntitiesService) {}

  @Get(':entity')
  getAll(@Param('entity') entity: string, @Query('limit') limit?: string) {
    this.validateEntity(entity);
    const parsedLimit = limit ? parseInt(limit, 10) : undefined;
    return this.entitiesService.findAll(entity, parsedLimit);
  }

  @Get(':entity/:id')
  getOne(@Param('entity') entity: string, @Param('id') id: string) {
    this.validateEntity(entity);
    return this.entitiesService.findOne(entity, id);
  }

  private validateEntity(entity: string, mutation = false) {
    if (!["students", "teachers", "thesis", "assignments", "grades", "schedule"].includes(entity)) {
      throw new BadRequestException("Loại dữ liệu không hợp lệ");
    }
    if (mutation && ["students", "teachers", "grades", "assignments", "schedule"].includes(entity)) {
      throw new BadRequestException("Hãy sử dụng nghiệp vụ quản lý học viên, điểm hoặc phân công tương ứng");
    }
  }

  @Post(':entity')
  create(@Param('entity') entity: string, @Body() body: any) {
    this.validateEntity(entity, true);
    this.logger.log(`[POST /api/${entity}] Đã nhận payload từ UploadMapping`);

    let itemsToSave: any[] | null = null;

    // Tự động giải mã và bóc tách danh sách từ UploadMapping
    if (Array.isArray(body)) {
      itemsToSave = body;
    } else if (body && typeof body === 'object') {
      if (Array.isArray(body.data)) itemsToSave = body.data;
      else if (Array.isArray(body.items)) itemsToSave = body.items;
      else if (Array.isArray(body[entity])) itemsToSave = body[entity];
      else {
        const foundArray = Object.values(body).find((val) => Array.isArray(val));
        if (foundArray) itemsToSave = foundArray as any[];
      }
    }

    // 🟢 BỔ SUNG: Tự động tạo Email cho Học viên nếu thiếu
    if (itemsToSave && (entity === 'students' || entity === 'hoc_vien')) {
      itemsToSave = itemsToSave.map((item) => {
        const maHv = item.maHocVien || item.ma_hoc_vien || item.mahv || item.id || Date.now();
        return {
          ...item,
          email: item.email || item.Email || `${maHv}@student.agu.edu.vn`,
        };
      });
    }

    // Nếu là thao tác lưu danh sách (Import Excel)
    if (itemsToSave) {
      const savedList = this.entitiesService.saveAll(entity, itemsToSave);
      const len = savedList.length;
      return {
        success: true,
        count: len,
        total: len,
        length: len,
        data: savedList,
      };
    }

    // 🟢 BỔ SUNG: Dành cho trường hợp tạo 1 học viên lẻ
    if (entity === 'students' || entity === 'hoc_vien') {
      const maHv = body.maHocVien || body.ma_hoc_vien || body.mahv || body.id || Date.now();
      body.email = body.email || body.Email || `${maHv}@student.agu.edu.vn`;
    }

    // Nếu là tạo 1 bản ghi lẻ
    const newItem = this.entitiesService.create(entity, body);
    return {
      success: true,
      count: 1,
      total: 1,
      data: newItem,
    };
  }

  @Put(':entity/:id')
  update(@Param('entity') entity: string, @Param('id') id: string, @Body() body: any) {
    this.validateEntity(entity, true);
    return this.entitiesService.update(entity, id, body);
  }

  @Delete(':entity/:id')
  remove(@Param('entity') entity: string, @Param('id') id: string) {
    this.validateEntity(entity, true);
    return this.entitiesService.delete(entity, id);
  }
}