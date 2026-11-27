import { ApiProperty } from '@nestjs/swagger';

export class HomeExcursionTypeDto {
  @ApiProperty({
    example: 'Новогодняя',
    description: 'Название типа экскурсии',
  })
  name: string;

  @ApiProperty({
    example: 1,
    description: 'Порядок вывода на главной странице (по возрастанию)',
  })
  homeOrder: number;
}
