import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { QueryMoviesDto } from './dto/query-movies.dto';
import { MoviesService } from './movies.service';

@ApiTags('Movies')
@Controller('movies')
export class MoviesController {
  constructor(private readonly moviesService: MoviesService) {}

  @Get()
  @ApiOperation({ summary: 'Lister les films (paginé, filtres, tri)' })
  findAll(@Query() query: QueryMoviesDto) {
    return this.moviesService.findAll(query);
  }
}