import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { DeleteResult } from 'mongodb';
import {
  ExcursionType,
  ExcursionTypeDocument,
} from './schemas/excursion-type.schema.js';
import {
  Excursion,
  ExcursionDocument,
} from '../excursions/schemas/excursions.schema.js';
import { CreateExcursionTypeDto } from './dto/create-excursion-type.dto.js';
import { UpdateExcursionTypeDto } from './dto/update-excursion-type.dto.js';
import { AdminExcursionTypeDto } from './dto/admin-excursion-type.dto.js';
import { ReorderResultDto } from './dto/reorder-excursion-types.dto.js';
import { BaseAdminService } from '../common/services/base-admin.service.js';
import { PaginationDto } from '../common/dto/pagination.dto.js';
import { PaginatedResponse } from '../common/interfaces/pagination.interface.js';
import { paginate } from '../common/utils/pagination.util.js';

@Injectable()
export class ExcursionTypesAdminService extends BaseAdminService<ExcursionTypeDocument> {
  constructor(
    @InjectModel(ExcursionType.name)
    excursionTypeModel: Model<ExcursionTypeDocument>,
    @InjectModel(Excursion.name)
    private readonly excursionModel: Model<ExcursionDocument>,
  ) {
    super(excursionTypeModel, {
      notFound: 'Тип экскурсии не найден',
      notFoundForUpdate: 'Тип экскурсии не найден',
      notFoundForDelete: 'Тип экскурсии не найден, удаление невозможно',
    });
  }

  async createType(dto: CreateExcursionTypeDto) {
    await this.ensureNameIsFree(dto.name);
    return this.create(dto);
  }

  async getAllTypes(
    pagination?: PaginationDto,
  ): Promise<PaginatedResponse<AdminExcursionTypeDto>> {
    const result = await paginate(this.model, {}, pagination, {
      homeOrder: 1,
      name: 1,
    });

    const today = new Date();
    const counts = await this.excursionModel
      .aggregate<{ _id: string; total: number; upcoming: number }>([
        { $match: { type: { $exists: true, $nin: [null, ''] } } },
        {
          $group: {
            _id: '$type',
            total: { $sum: 1 },
            upcoming: {
              $sum: {
                $cond: [
                  {
                    $gt: [
                      {
                        $size: {
                          $filter: {
                            input: '$excursionStartDates',
                            as: 'date',
                            cond: { $gte: ['$$date', today] },
                          },
                        },
                      },
                      0,
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ])
      .exec();

    const countsByName = new Map(counts.map((item) => [item._id, item]));

    return {
      ...result,
      items: result.items.map((item) => ({
        ...item,
        excursionsCount: countsByName.get(item.name)?.total ?? 0,
        upcomingExcursionsCount: countsByName.get(item.name)?.upcoming ?? 0,
      })),
    };
  }

  // Витрина главной: порядок типов одним запросом — homeOrder = индекс в массиве
  async reorderTypes(ids: string[]): Promise<ReorderResultDto> {
    const existing = await this.model
      .countDocuments({ _id: { $in: ids } })
      .exec();

    if (existing !== ids.length) {
      throw new BadRequestException(
        'В списке порядка есть неизвестные типы экскурсий',
      );
    }

    const result = await this.model.bulkWrite(
      ids.map((id, index) => ({
        updateOne: {
          filter: { _id: id },
          update: { $set: { homeOrder: index } },
        },
      })),
    );

    return { modifiedCount: result.modifiedCount };
  }

  async getType(id: string): Promise<ExcursionType> {
    return this.getById(id);
  }

  async updateType(id: string, dto: UpdateExcursionTypeDto) {
    const current = await this.getById(id);

    const renamed = dto.name !== undefined && dto.name !== current.name;
    if (renamed) {
      await this.ensureNameIsFree(dto.name);
    }

    const updated = await this.update(id, dto);

    // экскурсии ссылаются на тип по имени — при переименовании обновляем их
    if (renamed) {
      await this.excursionModel
        .updateMany({ type: current.name }, { $set: { type: dto.name } })
        .exec();
    }

    return updated;
  }

  async deleteType(id: string): Promise<DeleteResult> {
    const type = await this.getById(id);

    const excursionsCount = await this.excursionModel
      .countDocuments({ type: type.name })
      .exec();

    if (excursionsCount > 0) {
      throw new ConflictException(
        `Невозможно удалить тип: с ним связано экскурсий: ${excursionsCount}. Сначала переназначьте или удалите экскурсии.`,
      );
    }

    return this.delete(id);
  }

  private async ensureNameIsFree(name: string) {
    const existing = await this.model.exists({ name }).exec();

    if (existing) {
      throw new ConflictException(
        `Тип экскурсии с названием «${name}» уже существует`,
      );
    }
  }
}
