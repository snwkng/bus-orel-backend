import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ApiProperty } from '@nestjs/swagger';
import { Document } from 'mongoose';
import { BaseDocument } from '../../common/schemas/base-document.schema.js';

export type ExcursionTypeDocument = ExcursionType & Document;
@Schema({ timestamps: true, versionKey: false, collection: 'excursion-types' })
export class ExcursionType extends BaseDocument {
  @ApiProperty({
    example: 'Новогодняя',
    description: 'Название типа экскурсии',
  })
  @Prop({ type: String, required: true, trim: true, unique: true })
  name: string;

  @ApiProperty({
    example: true,
    description: 'Показывать карусель этого типа на главной странице',
  })
  @Prop({ type: Boolean, required: true, default: false })
  showOnHome: boolean;

  @ApiProperty({
    example: 1,
    description: 'Порядок вывода на главной странице (по возрастанию)',
  })
  @Prop({ type: Number, required: true, default: 0 })
  homeOrder: number;

  @ApiProperty({
    example: true,
    description: 'Тип активен (доступен для выбора и публичных фильтров)',
  })
  @Prop({ type: Boolean, required: true, default: true })
  active: boolean;
}

export const ExcursionTypeSchema = SchemaFactory.createForClass(ExcursionType);
