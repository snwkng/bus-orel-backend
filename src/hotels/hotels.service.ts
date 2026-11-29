import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, QueryFilter, isValidObjectId } from 'mongoose';
import { Hotel } from '../hotels/schemas/hotels.schema.js';
import { HotelQueryDto } from './dto/hotel-query.dto.js';
import { mapToSelectItem } from '../common/utils/mapper.util.js';
import { SelectItemDto } from '../common/dto/select-item.dto.js';
import { PaginationDto } from '../common/dto/pagination.dto.js';
import { PaginatedResponse } from '../common/interfaces/pagination.interface.js';
import { buildSort, paginate } from '../common/utils/pagination.util.js';

@Injectable()
export class HotelsService {
  constructor(
    @InjectModel(Hotel.name)
    private readonly hotelModel: Model<Hotel>,
  ) {}

  async getHotels(
    params: HotelQueryDto,
    pagination?: PaginationDto,
  ): Promise<PaginatedResponse<Hotel>> {
    const filter: QueryFilter<Hotel> = { published: true };

    if (params.city) {
      filter['address.city'] = params.city;
    }

    if (params.seaType) {
      filter.seaType = params.seaType;
    }

    return paginate(
      this.hotelModel,
      filter,
      pagination,
      buildSort(params?.sortBy, params?.sortDir),
      // карточке тура нужны только эти поля; images — первый элемент (превью)
      {
        name: 1,
        slug: 1,
        minPrice: 1,
        'address.city': 1,
        images: { $slice: 1 },
        updatedAt: 1,
      },
    );
  }

  async getHotel(idOrSlug: string): Promise<Hotel> {
    // ЧПУ: ObjectId — старый формат ссылки, иначе ищем по slug
    const filter: QueryFilter<Hotel> = isValidObjectId(idOrSlug)
      ? { _id: idOrSlug, published: true }
      : { slug: idOrSlug, published: true };
    const hotel = await this.hotelModel.findOne(filter).lean().exec();

    if (!hotel) {
      throw new NotFoundException('Страница не найдена');
    }

    return hotel as Hotel;
  }

  async getSeaList(): Promise<SelectItemDto[]> {
    const res = await this.hotelModel.distinct('seaType', { published: true });
    return mapToSelectItem(res);
  }

  async getCitiesList(seaType?: string): Promise<SelectItemDto[]> {
    const filter: QueryFilter<Hotel> = { published: true };
    if (seaType) {
      filter.seaType = seaType;
    }
    const res = await this.hotelModel.distinct('address.city', filter);
    return mapToSelectItem(res);
  }
}
