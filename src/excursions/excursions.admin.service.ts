import { Injectable, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { QueryFilter, Model } from 'mongoose';
import { Excursion, ExcursionDocument } from './schemas/excursions.schema.js';
import {
  ExcursionType,
  ExcursionTypeDocument,
} from '../excursion-types/schemas/excursion-type.schema.js';
import { CreateExcursionDto } from './dto/create-excursion.dto.js';
import { UpdateExcursionDto } from './dto/update-excursion.dto.js';
import { mapToSelectItem } from '../common/utils/mapper.util.js';
import { SelectItemDto } from '../common/dto/select-item.dto.js';
import { ExcursionQueryDto } from './dto/excursion-query.dto.js';
import { PaginationDto } from '../common/dto/pagination.dto.js';
import { PaginatedResponse } from '../common/interfaces/pagination.interface.js';
import { BaseAdminService } from '../common/services/base-admin.service.js';
import { buildSort, paginate } from '../common/utils/pagination.util.js';
import { generateUniqueSlug } from '../common/utils/slug.util.js';

@Injectable()
export class ExcursionsAdminService extends BaseAdminService<ExcursionDocument> {
  constructor(
    @InjectModel(Excursion.name)
    excursionModel: Model<ExcursionDocument>,
    @InjectModel(ExcursionType.name)
    private readonly excursionTypeModel: Model<ExcursionTypeDocument>,
  ) {
    super(excursionModel, {
      notFound: 'Экскурсия не найдена',
      notFoundForUpdate: 'Экскурсия не найдена',
      notFoundForDelete: 'Экскурсия не найдена, удаление невозможно',
    });
  }

  async createExcursion(dto: CreateExcursionDto) {
    await this.assertTypeIsUsable(dto.type);
    const slug = await generateUniqueSlug(this.model, dto.name);
    return this.create({ ...dto, slug });
  }

  async getAllExcursions(
    params: ExcursionQueryDto,
    pagination?: PaginationDto,
  ): Promise<PaginatedResponse<Excursion>> {
    const filter: QueryFilter<ExcursionDocument> = {};

    if (params?.city) {
      filter['cities'] = params.city;
    }
    if (params?.type) {
      filter['type'] = params.type;
    }
    if (params?.search) {
      const search = params.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = { $regex: search, $options: 'i' };
      filter.$or = [{ name: regex }, { type: regex }, { cities: regex }];
    }

    return paginate(
      this.model,
      filter,
      pagination,
      buildSort(params?.sortBy, params?.sortDir),
      // тяжёлые поля не нужны в таблице админки (images нужен целиком — счётчик +N)
      {
        description: 0,
        thePriceIncludes: 0,
        additionallyPaid: 0,
        hotelName: 0,
      },
    );
  }

  async getExcursion(id: string): Promise<Excursion> {
    return this.getById(id);
  }

  async updateExcursion(id: string, dto: UpdateExcursionDto) {
    if (dto.type !== undefined) {
      await this.assertTypeIsUsable(dto.type);
    }
    return this.update(id, dto);
  }

  async deleteExcursion(id: string) {
    return this.delete(id);
  }

  async getCitiesList(): Promise<SelectItemDto[]> {
    const res = await this.model.distinct('cities').exec();
    return mapToSelectItem(res.filter(Boolean));
  }

  async getTypesList(): Promise<SelectItemDto[]> {
    // справочник типов — источник для селекта в форме экскурсии
    const types = await this.excursionTypeModel
      .find({ active: true })
      .sort({ name: 1 })
      .select({ name: 1 })
      .lean()
      .exec();
    return mapToSelectItem(types.map((t) => t.name));
  }

  // экскурсию можно сохранить только с активным типом из справочника
  private async assertTypeIsUsable(typeName: string) {
    const usable = await this.excursionTypeModel
      .exists({ name: typeName, active: true })
      .exec();

    if (!usable) {
      throw new BadRequestException(
        `Тип экскурсии «${typeName}» не найден в справочнике или неактивен`,
      );
    }
  }
}
