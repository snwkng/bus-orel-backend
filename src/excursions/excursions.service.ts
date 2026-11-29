import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  Model,
  PipelineStage,
  QueryFilter,
  Types,
  isValidObjectId,
} from 'mongoose';
import { Excursion, ExcursionDocument } from './schemas/excursions.schema.js';
import {
  ExcursionType,
  ExcursionTypeDocument,
} from '../excursion-types/schemas/excursion-type.schema.js';
import { ExcursionQueryDto } from './dto/excursion-query.dto.js';
import { mapToSelectItem } from '../common/utils/mapper.util.js';
import { SelectItemDto } from '../common/dto/select-item.dto.js';
import { PaginationDto } from '../common/dto/pagination.dto.js';
import { PaginatedResponse } from '../common/interfaces/pagination.interface.js';

// Стейдж агрегации: оставляет только будущие даты и сортирует их по возрастанию
function buildFutureDatesStage(today: Date): PipelineStage {
  return {
    $addFields: {
      excursionStartDates: {
        $sortArray: {
          input: {
            $filter: {
              input: '$excursionStartDates',
              as: 'date',
              cond: { $gte: ['$$date', today] },
            },
          },
          sortBy: 1,
        },
      },
    },
  };
}

@Injectable()
export class ExcursionsService {
  constructor(
    @InjectModel(Excursion.name)
    private readonly excursionModel: Model<ExcursionDocument>,
    @InjectModel(ExcursionType.name)
    private readonly excursionTypeModel: Model<ExcursionTypeDocument>,
  ) {}

  async getAllExcursions(
    params: ExcursionQueryDto,
    pagination?: PaginationDto,
  ): Promise<PaginatedResponse<Excursion>> {
    const { page = 1, limit = 20 } = pagination ?? {};
    const today = new Date();

    const matchFilter: QueryFilter<ExcursionDocument> = {
      excursionStartDates: { $elemMatch: { $gte: today } },
      ...(params?.city ? { cities: params.city } : {}),
      ...(params?.type ? { type: params.type } : {}),
    };

    const sort: Record<string, 1 | -1> = params?.sortBy
      ? { [params.sortBy]: params.sortDir === 'asc' ? 1 : -1 }
      : { createdAt: -1 };

    const pipeline: PipelineStage[] = [
      { $match: matchFilter },
      buildFutureDatesStage(today),
      { $sort: sort },
      // карточке экскурсии нужны только эти поля; images — первый элемент (превью)
      {
        $project: {
          name: 1,
          slug: 1,
          type: 1,
          cities: 1,
          price: 1,
          excursionStartDates: 1,
          images: { $slice: ['$images', 1] },
          updatedAt: 1,
        },
      },
    ];

    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      this.excursionModel
        .aggregate([...pipeline, { $skip: skip }, { $limit: limit }])
        .exec(),
      this.excursionModel.countDocuments(matchFilter).exec(),
    ]);

    return {
      items: data,
      meta: {
        total,
        page,
        limit,
        lastPage: Math.ceil(total / limit),
      },
    };
  }

  async getExcursion(idOrSlug: string) {
    const today = new Date();
    // ЧПУ: ObjectId — старый формат ссылки, иначе ищем по slug
    const match = isValidObjectId(idOrSlug)
      ? { _id: new Types.ObjectId(idOrSlug) }
      : { slug: idOrSlug };
    const result = await this.excursionModel
      .aggregate([{ $match: match }, buildFutureDatesStage(today)])
      .exec();

    const excursion = result[0];

    if (!excursion) {
      throw new NotFoundException('Экскурсия не найдена');
    }

    return excursion;
  }

  async getCitiesList(): Promise<SelectItemDto[]> {
    const today = new Date();

    // Возвращаем только те города, где есть актуальные экскурсии
    const res = await this.excursionModel
      .distinct('cities', {
        excursionStartDates: { $elemMatch: { $gte: today } },
      })
      .exec();
    return mapToSelectItem(res);
  }

  async getTypesList(): Promise<SelectItemDto[]> {
    const today = new Date();

    // Возвращаем только активные типы справочника, по которым есть актуальные экскурсии
    const usedNames = await this.excursionModel
      .distinct('type', {
        type: { $exists: true, $nin: [null, ''] },
        excursionStartDates: { $elemMatch: { $gte: today } },
      })
      .exec();

    if (!usedNames.length) {
      return [];
    }

    const types = await this.excursionTypeModel
      .find({ active: true, name: { $in: usedNames } })
      .sort({ homeOrder: 1, name: 1 })
      .select({ name: 1 })
      .lean()
      .exec();

    return mapToSelectItem(types.map((t) => t.name));
  }
}
