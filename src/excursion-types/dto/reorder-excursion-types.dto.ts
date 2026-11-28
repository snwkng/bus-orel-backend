import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsMongoId,
} from 'class-validator';

export class ReorderExcursionTypesDto {
  @ApiProperty({
    example: ['665f1f77bcf86cd799439011', '665f1f77bcf86cd799439012'],
    description:
      'Id типов в новом порядке: homeOrder каждого типа становится равен его индексу в массиве',
    type: [String],
  })
  @IsArray()
  @ArrayNotEmpty({ message: 'Список типов не должен быть пустым' })
  @ArrayUnique({ message: 'Список типов содержит дубликаты' })
  @IsMongoId({ each: true })
  readonly ids: string[];
}

export class ReorderResultDto {
  @ApiProperty({
    example: 7,
    description: 'Количество типов, у которых изменился homeOrder',
  })
  modifiedCount: number;
}
