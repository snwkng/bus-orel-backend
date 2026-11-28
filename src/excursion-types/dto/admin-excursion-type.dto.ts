import { ApiProperty } from '@nestjs/swagger';
import { ExcursionType } from '../schemas/excursion-type.schema.js';

// Тип экскурсии в админском списке: документ справочника + счётчики экскурсий
export class AdminExcursionTypeDto extends ExcursionType {
  @ApiProperty({
    example: 5,
    description: 'Сколько всего экскурсий привязано к типу',
  })
  excursionsCount: number;

  @ApiProperty({
    example: 2,
    description: 'Сколько экскурсий типа имеет будущие даты начала',
  })
  upcomingExcursionsCount: number;
}
