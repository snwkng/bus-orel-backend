import { Controller, Get, Header } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ExcursionTypesService } from './excursion-types.service.js';
import { HomeExcursionTypeDto } from './dto/home-excursion-type.dto.js';
import { ApiWrappedResponse } from '../common/decorators/api-wrapped-response.decorator.js';

@ApiTags('ExcursionTypes')
@Controller('excursion-types')
export class ExcursionTypesController {
  constructor(private readonly excursionTypesService: ExcursionTypesService) {}

  @ApiOperation({ summary: 'Get excursion types for the home page showcase' })
  @ApiWrappedResponse(HomeExcursionTypeDto, { isArray: true })
  @Header('Cache-Control', 'public, max-age=3600')
  @Get('home')
  getHomeTypes(): Promise<HomeExcursionTypeDto[]> {
    return this.excursionTypesService.getHomeTypes();
  }
}
