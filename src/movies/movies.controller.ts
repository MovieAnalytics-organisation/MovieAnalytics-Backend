import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CreateMovieDto } from './dto/create-movie.dto';
import { QueryMoviesDto } from './dto/query-movies.dto';
import { UpdateMovieDto } from './dto/update-movie.dto';
import { MoviesService } from './movies.service';

const tmdbIdPipe = new ParseIntPipe({
  exceptionFactory: () =>
    new BadRequestException('tmdbId doit être un nombre entier.'),
});

@ApiTags('Movies')
@Controller('movies')
export class MoviesController {
  constructor(private readonly moviesService: MoviesService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Lister les films (paginé, filtres, tri)' })
  @ApiOkResponse({
    description: 'Une page de films et ses métadonnées de pagination.',
  })
  findAll(@Query() query: QueryMoviesDto) {
    return this.moviesService.findAll(query);
  }

  @Get(':tmdbId')
  @Public()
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

  @Post()
  @Roles('admin')
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Ajouter un film (administrateur)' })
  @ApiCreatedResponse({ description: 'Film créé.' })
  @ApiBadRequestResponse({ description: 'Données invalides.' })
  @ApiConflictResponse({
    description: 'Un film avec cet identifiant existe déjà.',
  })
  create(@Body() dto: CreateMovieDto) {
    return this.moviesService.create(dto);
  }

  @Patch(':tmdbId')
  @Roles('admin')
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Modifier un film (administrateur)' })
  @ApiParam({
    name: 'tmdbId',
    description: 'Identifiant TMDB du film',
    example: 1726,
  })
  @ApiOkResponse({ description: 'Film modifié.' })
  @ApiBadRequestResponse({ description: 'Données invalides.' })
  @ApiNotFoundResponse({ description: 'Aucun film avec cet identifiant.' })
  update(
    @Param('tmdbId', tmdbIdPipe) tmdbId: number,
    @Body() dto: UpdateMovieDto,
  ) {
    return this.moviesService.update(tmdbId, dto);
  }

  @Delete(':tmdbId')
  @Roles('admin')
  @ApiBearerAuth('bearer')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Supprimer un film (administrateur)' })
  @ApiParam({
    name: 'tmdbId',
    description: 'Identifiant TMDB du film',
    example: 1726,
  })
  @ApiNoContentResponse({ description: 'Film supprimé.' })
  @ApiNotFoundResponse({ description: 'Aucun film avec cet identifiant.' })
  remove(@Param('tmdbId', tmdbIdPipe) tmdbId: number) {
    return this.moviesService.remove(tmdbId);
  }
}
