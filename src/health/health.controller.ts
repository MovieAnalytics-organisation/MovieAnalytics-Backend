import { Controller, Get } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  @Get()
  @Public()
  @SkipThrottle()
  @ApiOperation({ summary: "Vérifier l'état du service" })
  @ApiOkResponse({ description: 'Le service est disponible.' })
  check() {
    return {
      status: 'ok',
      service: 'bookmymovie-api',
      timestamp: new Date().toISOString(),
    };
  }
}
