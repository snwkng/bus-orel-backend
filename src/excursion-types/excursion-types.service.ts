import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  ExcursionType,
  ExcursionTypeDocument,
} from './schemas/excursion-type.schema.js';
import {
  Excursion,
  ExcursionDocument,
} from '../excursions/schemas/excursions.schema.js';
import { HomeExcursionTypeDto } from './dto/home-excursion-type.dto.js';

@Injectable()
export class ExcursionTypesService {
  constructor(
    @InjectModel(ExcursionType.name)
    private readonly excursionTypeModel: Model<ExcursionTypeDocument>,
    @InjectModel(Excursion.name)
    private readonly excursionModel: Model<ExcursionDocument>,
  ) {}

  // Витрина главной: активные типы с showOnHome, по которым есть актуальные экскурсии
  async getHomeTypes(): Promise<HomeExcursionTypeDto[]> {
    const today = new Date();

    const usedNames = await this.excursionModel
      .distinct('type', {
        type: { $exists: true, $nin: [null, ''] },
        excursionStartDates: { $elemMatch: { $gte: today } },
      })
      .exec();

    if (!usedNames.length) {
      return [];
    }

    return this.excursionTypeModel
      .find({ active: true, showOnHome: true, name: { $in: usedNames } })
      .sort({ homeOrder: 1, name: 1 })
      .select({ name: 1, homeOrder: 1 })
      .lean()
      .exec();
  }
}
