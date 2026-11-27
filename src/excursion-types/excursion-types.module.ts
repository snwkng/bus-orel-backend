import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ExcursionTypesController } from './excursion-types.controller.js';
import { ExcursionTypesAdminController } from './excursion-types.admin.controller.js';
import { ExcursionTypesService } from './excursion-types.service.js';
import { ExcursionTypesAdminService } from './excursion-types.admin.service.js';
import {
  ExcursionType,
  ExcursionTypeSchema,
} from './schemas/excursion-type.schema.js';
import {
  Excursion,
  ExcursionSchema,
} from '../excursions/schemas/excursions.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ExcursionType.name, schema: ExcursionTypeSchema },
      // экскурсии ссылаются на тип по имени: каскад при переименовании, guard при удалении
      { name: Excursion.name, schema: ExcursionSchema },
    ]),
  ],
  controllers: [ExcursionTypesController, ExcursionTypesAdminController],
  providers: [ExcursionTypesService, ExcursionTypesAdminService],
})
export class ExcursionTypesModule {}
