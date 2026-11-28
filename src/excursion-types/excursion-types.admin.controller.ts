import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DeleteResult } from 'mongodb';
import { ExcursionTypesAdminService } from './excursion-types.admin.service.js';
import { CreateExcursionTypeDto } from './dto/create-excursion-type.dto.js';
import { UpdateExcursionTypeDto } from './dto/update-excursion-type.dto.js';
import { AdminExcursionTypeDto } from './dto/admin-excursion-type.dto.js';
import {
  ReorderExcursionTypesDto,
  ReorderResultDto,
} from './dto/reorder-excursion-types.dto.js';
import { ExcursionType } from './schemas/excursion-type.schema.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard.js';
import { PaginationDto } from '../common/dto/pagination.dto.js';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import { ApiWrappedResponse } from '../common/decorators/api-wrapped-response.decorator.js';
import { DeleteResultDto } from '../common/dto/delete-result.dto.js';

@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@ApiTags('AdminExcursionTypes')
@Controller('admin/excursion-types')
export class ExcursionTypesAdminController {
  constructor(
    private readonly excursionTypesAdminService: ExcursionTypesAdminService,
  ) {}

  @ApiOperation({ summary: 'Create excursion type' })
  @ApiWrappedResponse(ExcursionType, { status: 201 })
  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateExcursionTypeDto) {
    return this.excursionTypesAdminService.createType(dto);
  }

  @ApiOperation({ summary: 'Get all excursion types' })
  @ApiWrappedResponse(AdminExcursionTypeDto, { isArray: true, paginated: true })
  @Get()
  getAll(@Query() pagination: PaginationDto) {
    return this.excursionTypesAdminService.getAllTypes(pagination);
  }

  @ApiOperation({
    summary:
      'Reorder excursion types (homeOrder каждого типа = его индекс в массиве ids)',
  })
  @ApiWrappedResponse(ReorderResultDto)
  @Put('order')
  reorder(@Body() dto: ReorderExcursionTypesDto): Promise<ReorderResultDto> {
    return this.excursionTypesAdminService.reorderTypes(dto.ids);
  }

  @ApiOperation({ summary: 'Get one excursion type' })
  @ApiWrappedResponse(ExcursionType)
  @Get(':id')
  getOne(@Param('id', ParseObjectIdPipe) id: string): Promise<ExcursionType> {
    return this.excursionTypesAdminService.getType(id);
  }

  @ApiOperation({ summary: 'Update excursion type' })
  @ApiWrappedResponse(ExcursionType)
  @Put(':id')
  update(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateExcursionTypeDto,
  ): Promise<ExcursionType> {
    return this.excursionTypesAdminService.updateType(id, dto);
  }

  @ApiOperation({ summary: 'Delete excursion type' })
  @ApiWrappedResponse(DeleteResultDto)
  @Delete(':id')
  delete(@Param('id', ParseObjectIdPipe) id: string): Promise<DeleteResult> {
    return this.excursionTypesAdminService.deleteType(id);
  }
}
