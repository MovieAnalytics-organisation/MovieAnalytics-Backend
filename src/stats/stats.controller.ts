import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import {
  QueryGenreStatsDto,
  QueryLanguageStatsDto,
  QueryPopularityRatingDto,
  QueryKpisDto,
} from './dto/query-stats.dto';
import { StatsService } from './stats.service';

// Statistiques publiques : le tableau de bord utilisateur les lit sans jeton
@Public()
@ApiTags('Stats')
@Controller('stats')
export class StatsController {
  constructor(private readonly statsService: StatsService) {}

  @Get('kpis')
  @ApiOperation({ summary: 'Indicateurs du tableau de bord utilisateur' })
  @ApiOkResponse({ description: 'Les indicateurs les plus récents.' })
  @ApiNotFoundResponse({
    description: "Le pipeline n'a pas encore calculé les indicateurs.",
  })
  getKpis(@Query() query: QueryKpisDto) {
    return this.statsService.getKpis(query);
  }

  @Get('genres')
  @ApiOperation({
    summary:
      'Genres les plus représentés (sortBy=movieCount) ou les mieux notés (sortBy=averageRating)',
  })
  @ApiOkResponse({
    description: 'Une ligne par genre et la date de mise à jour.',
  })
  @ApiBadRequestResponse({ description: 'Paramètre sortBy invalide.' })
  getGenres(@Query() query: QueryGenreStatsDto) {
    return this.statsService.getGenres(query);
  }

  @Get('languages')
  @ApiOperation({ summary: 'Langues avec le plus de films bien notés' })
  @ApiOkResponse({
    description: 'Une ligne par langue et la date de mise à jour.',
  })
  @ApiBadRequestResponse({ description: 'Paramètres invalides.' })
  getLanguages(@Query() query: QueryLanguageStatsDto) {
    return this.statsService.getLanguages(query);
  }

  @Get('popularity-rating')
  @ApiOperation({
    summary:
      'Corrélation entre popularité et note, avec un échantillon pour le nuage de points',
  })
  @ApiOkResponse({
    description:
      'Coefficients de Pearson et de Spearman, et jusqu’à 2000 films (tmdbId, title, popularity, voteAverage).',
  })
  @ApiNotFoundResponse({ description: 'Aucune donnée pour ce genre.' })
  getPopularityRating(@Query() query: QueryPopularityRatingDto) {
    return this.statsService.getPopularityRating(query);
  }
}