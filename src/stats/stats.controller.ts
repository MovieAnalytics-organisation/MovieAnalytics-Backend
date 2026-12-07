import { Controller, Get } from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { StatsService } from './stats.service';
import { Public } from '../common/decorators/public.decorator';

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
  getKpis() {
    return this.statsService.getKpis();
  }

  @Get('genres')
  @ApiOperation({
    summary: 'Note moyenne, médiane et nombre de films par genre',
  })
  @ApiOkResponse({
    description: 'Une ligne par genre et la date de mise à jour.',
  })
  getGenres() {
    return this.statsService.getGenres();
  }

  @Get('roi')
  @ApiOperation({
    summary: 'Rentabilité médiane par genre et tranche de budget',
  })
  @ApiOkResponse({
    description: 'Une ligne par genre et tranche, et la date de mise à jour.',
  })
  getRoi() {
    return this.statsService.getRoi();
  }

  @Get('decades')
  @ApiOperation({
    summary: 'Nombre de films, durée et note moyennes par décennie',
  })
  @ApiOkResponse({
    description: 'Une ligne par décennie et la date de mise à jour.',
  })
  getDecades() {
    return this.statsService.getDecades();
  }
}
