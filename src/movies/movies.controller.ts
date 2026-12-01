import {
  BadRequestException,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { QueryMoviesDto } from './dto/query-movies.dto';
import { MoviesService } from './movies.service';

@ApiTags('Movies')
@Controller('movies')
export class MoviesController {
  constructor(private readonly moviesService: MoviesService) {}

  @Get()
  @ApiOperation({ summary: 'Lister les films (paginé, filtres, tri)' })
  @ApiOkResponse({
    description: 'Une page de films et ses métadonnées de pagination.',
  })
  findAll(@Query() query: QueryMoviesDto) {
    return this.moviesService.findAll(query);
  }

  @Get(':tmdbId')
  @ApiOperation({ summary: "Consulter le détail d'un film" })
  @ApiParam({
    name: 'tmdbId',
    description: 'Identifiant TMDB du film',
    example: 1726,
  })
  @ApiOkResponse({ description: 'Le film demandé.' })
  @ApiNotFoundResponse({ description: 'Aucun film avec cet identifiant.' })
  findOne(
    @Param(
      'tmdbId',
      new ParseIntPipe({
        exceptionFactory: () =>
          new BadRequestException('tmdbId doit être un nombre entier.'),
      }),
    )
    tmdbId: number,
  ) {
    return this.moviesService.findOne(tmdbId);
  }
}
