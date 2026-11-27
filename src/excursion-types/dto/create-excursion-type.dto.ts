import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateExcursionTypeDto {
  @ApiProperty({
    example: 'Новогодняя',
    description: 'Название типа экскурсии',
  })
  @IsString()
  @IsNotEmpty({ message: 'Название типа экскурсии обязательно' })
  readonly name: string;

  @ApiPropertyOptional({
    example: true,
    description: 'Показывать карусель этого типа на главной странице',
  })
  @IsOptional()
  @IsBoolean()
  readonly showOnHome?: boolean;

  @ApiPropertyOptional({
    example: 1,
    description: 'Порядок вывода на главной странице (по возрастанию)',
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  readonly homeOrder?: number;

  @ApiPropertyOptional({
    example: true,
    description: 'Тип активен (доступен для выбора и публичных фильтров)',
  })
  @IsOptional()
  @IsBoolean()
  readonly active?: boolean;
}
