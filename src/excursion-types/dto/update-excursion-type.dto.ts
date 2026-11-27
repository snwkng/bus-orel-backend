import { PartialType } from '@nestjs/swagger';
import { CreateExcursionTypeDto } from './create-excursion-type.dto.js';

export class UpdateExcursionTypeDto extends PartialType(
  CreateExcursionTypeDto,
) {}
