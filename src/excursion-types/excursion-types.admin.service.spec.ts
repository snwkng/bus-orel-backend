import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { ExcursionTypesAdminService } from './excursion-types.admin.service.js';
import { ExcursionType } from './schemas/excursion-type.schema.js';
import { Excursion } from '../excursions/schemas/excursions.schema.js';

describe('ExcursionTypesAdminService', () => {
  let service: ExcursionTypesAdminService;
  const excursionTypeModel = {
    exists: vi.fn(),
    find: vi.fn(),
    findById: vi.fn(),
    findByIdAndUpdate: vi.fn(),
    countDocuments: vi.fn(),
    bulkWrite: vi.fn(),
    deleteOne: vi.fn(),
  };
  const excursionModel = {
    countDocuments: vi.fn(),
    updateMany: vi.fn(),
    aggregate: vi.fn(),
  };

  const validId = '507f1f77bcf86cd799439011';
  const existingType = { _id: validId, name: 'Обзорная' };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExcursionTypesAdminService,
        {
          provide: getModelToken(ExcursionType.name),
          useValue: excursionTypeModel,
        },
        { provide: getModelToken(Excursion.name), useValue: excursionModel },
      ],
    }).compile();

    service = module.get<ExcursionTypesAdminService>(
      ExcursionTypesAdminService,
    );
  });

  describe('createType', () => {
    it('бросает Conflict, если тип с таким названием уже существует', async () => {
      excursionTypeModel.exists.mockReturnValue({
        exec: vi.fn().mockResolvedValue({ _id: validId }),
      });

      await expect(service.createType({ name: 'Обзорная' })).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('updateType', () => {
    it('бросает NotFound, если тип не найден', async () => {
      excursionTypeModel.findById.mockReturnValue({
        exec: vi.fn().mockResolvedValue(null),
      });

      await expect(
        service.updateType(validId, { name: 'Новая' }),
      ).rejects.toThrow(NotFoundException);
      expect(excursionTypeModel.findByIdAndUpdate).not.toHaveBeenCalled();
    });

    it('бросает Conflict при переименовании в занятое название', async () => {
      excursionTypeModel.findById.mockReturnValue({
        exec: vi.fn().mockResolvedValue(existingType),
      });
      excursionTypeModel.exists.mockReturnValue({
        exec: vi.fn().mockResolvedValue({ _id: 'other' }),
      });

      await expect(
        service.updateType(validId, { name: 'Природная' }),
      ).rejects.toThrow(ConflictException);
      expect(excursionTypeModel.findByIdAndUpdate).not.toHaveBeenCalled();
      expect(excursionModel.updateMany).not.toHaveBeenCalled();
    });

    it('при переименовании каскадно обновляет тип в экскурсиях', async () => {
      excursionTypeModel.findById.mockReturnValue({
        exec: vi.fn().mockResolvedValue(existingType),
      });
      excursionTypeModel.exists.mockReturnValue({
        exec: vi.fn().mockResolvedValue(null),
      });
      const updated = { ...existingType, name: 'Новая' };
      // BaseAdminService.update не вызывает .exec() — await'ит запрос напрямую
      excursionTypeModel.findByIdAndUpdate.mockResolvedValue(updated);
      excursionModel.updateMany.mockReturnValue({
        exec: vi.fn().mockResolvedValue({ modifiedCount: 2 }),
      });

      await expect(
        service.updateType(validId, { name: 'Новая' }),
      ).resolves.toEqual(updated);
      expect(excursionModel.updateMany).toHaveBeenCalledWith(
        { type: 'Обзорная' },
        { $set: { type: 'Новая' } },
      );
    });

    it('без смены названия каскад не выполняется', async () => {
      excursionTypeModel.findById.mockReturnValue({
        exec: vi.fn().mockResolvedValue(existingType),
      });
      excursionTypeModel.findByIdAndUpdate.mockResolvedValue({
        ...existingType,
        homeOrder: 5,
      });

      await service.updateType(validId, { homeOrder: 5 });

      expect(excursionTypeModel.exists).not.toHaveBeenCalled();
      expect(excursionModel.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('getAllTypes', () => {
    it('добавляет к типам счётчики экскурсий (всего и с будущими датами)', async () => {
      const chain = {
        select: vi.fn().mockReturnThis(),
        sort: vi.fn().mockReturnThis(),
        skip: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        lean: vi.fn().mockReturnThis(),
        exec: vi
          .fn()
          .mockResolvedValue([{ name: 'Обзорная' }, { name: 'Скрытая' }]),
      };
      excursionTypeModel.find.mockReturnValue(chain);
      excursionTypeModel.countDocuments.mockReturnValue({
        exec: vi.fn().mockResolvedValue(2),
      });
      excursionModel.aggregate.mockReturnValue({
        exec: vi
          .fn()
          .mockResolvedValue([{ _id: 'Обзорная', total: 3, upcoming: 1 }]),
      });

      const result = await service.getAllTypes();

      expect(result.items).toEqual([
        { name: 'Обзорная', excursionsCount: 3, upcomingExcursionsCount: 1 },
        { name: 'Скрытая', excursionsCount: 0, upcomingExcursionsCount: 0 },
      ]);
      expect(result.meta.total).toBe(2);
    });
  });

  describe('reorderTypes', () => {
    it('бросает BadRequest, если в списке есть неизвестные id', async () => {
      excursionTypeModel.countDocuments.mockReturnValue({
        exec: vi.fn().mockResolvedValue(1),
      });

      await expect(
        service.reorderTypes([validId, '507f1f77bcf86cd799439012']),
      ).rejects.toThrow(BadRequestException);
      expect(excursionTypeModel.bulkWrite).not.toHaveBeenCalled();
    });

    it('выставляет homeOrder по индексу в массиве одним bulkWrite', async () => {
      const ids = ['507f1f77bcf86cd799439011', '507f1f77bcf86cd799439012'];
      excursionTypeModel.countDocuments.mockReturnValue({
        exec: vi.fn().mockResolvedValue(2),
      });
      excursionTypeModel.bulkWrite.mockResolvedValue({ modifiedCount: 2 });

      await expect(service.reorderTypes(ids)).resolves.toEqual({
        modifiedCount: 2,
      });
      expect(excursionTypeModel.bulkWrite).toHaveBeenCalledWith([
        {
          updateOne: {
            filter: { _id: ids[0] },
            update: { $set: { homeOrder: 0 } },
          },
        },
        {
          updateOne: {
            filter: { _id: ids[1] },
            update: { $set: { homeOrder: 1 } },
          },
        },
      ]);
    });
  });

  describe('deleteType', () => {
    it('бросает Conflict, если с типом связаны экскурсии, и не удаляет его', async () => {
      excursionTypeModel.findById.mockReturnValue({
        exec: vi.fn().mockResolvedValue(existingType),
      });
      excursionModel.countDocuments.mockReturnValue({
        exec: vi.fn().mockResolvedValue(3),
      });

      await expect(service.deleteType(validId)).rejects.toThrow(
        ConflictException,
      );
      expect(excursionTypeModel.deleteOne).not.toHaveBeenCalled();
    });

    it('удаляет тип, если связанных экскурсий нет', async () => {
      excursionTypeModel.findById.mockReturnValue({
        exec: vi.fn().mockResolvedValue(existingType),
      });
      excursionModel.countDocuments.mockReturnValue({
        exec: vi.fn().mockResolvedValue(0),
      });
      const deleteResult = { deletedCount: 1 };
      excursionTypeModel.deleteOne.mockReturnValue({
        exec: vi.fn().mockResolvedValue(deleteResult),
      });

      await expect(service.deleteType(validId)).resolves.toEqual(deleteResult);
      expect(excursionTypeModel.deleteOne).toHaveBeenCalledWith({
        _id: validId,
      });
    });
  });
});
