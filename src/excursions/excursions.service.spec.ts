import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { NotFoundException } from '@nestjs/common';
import { ExcursionsService } from './excursions.service.js';
import { Excursion } from './schemas/excursions.schema.js';
import { ExcursionType } from '../excursion-types/schemas/excursion-type.schema.js';

describe('ExcursionsService', () => {
  let service: ExcursionsService;
  const excursionModel = { aggregate: vi.fn() };
  const excursionTypeModel = { find: vi.fn() };

  const validId = '507f1f77bcf86cd799439011';

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExcursionsService,
        { provide: getModelToken(Excursion.name), useValue: excursionModel },
        {
          provide: getModelToken(ExcursionType.name),
          useValue: excursionTypeModel,
        },
      ],
    }).compile();

    service = module.get<ExcursionsService>(ExcursionsService);
  });

  describe('getExcursion', () => {
    it('бросает NotFound, если экскурсия не найдена', async () => {
      excursionModel.aggregate.mockReturnValue({
        exec: vi.fn().mockResolvedValue([]),
      });

      await expect(service.getExcursion(validId)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('возвращает экскурсию с пустым массивом дат, если все даты в прошлом', async () => {
      const excursion = {
        _id: validId,
        name: 'Тур',
        excursionStartDates: [] as Date[],
      };
      excursionModel.aggregate.mockReturnValue({
        exec: vi.fn().mockResolvedValue([excursion]),
      });

      await expect(service.getExcursion(validId)).resolves.toEqual(excursion);
    });

    it('возвращает экскурсию с будущими датами', async () => {
      const excursion = {
        _id: validId,
        name: 'Тур',
        excursionStartDates: [new Date('2099-01-01')],
      };
      excursionModel.aggregate.mockReturnValue({
        exec: vi.fn().mockResolvedValue([excursion]),
      });

      await expect(service.getExcursion(validId)).resolves.toEqual(excursion);
    });
  });
});
