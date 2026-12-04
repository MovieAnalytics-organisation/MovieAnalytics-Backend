import { Body, Controller, Header, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { ProblemDetailsDto } from '../common/dto/problem-details.dto';
import { LOGIN_THROTTLE } from '../config/security.config';
import { AuthService } from './auth.service';
import { CreateTokenDto } from './dto/create-token.dto';
import { TokenResponseDto } from './dto/token-response.dto';

@ApiTags('Auth')
@Controller({ path: 'auth', version: '1' })
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('tokens')
  @Public()
  @Throttle(LOGIN_THROTTLE)
  @Header('Cache-Control', 'no-store')
  @Header('Pragma', 'no-cache')
  @ApiOperation({ summary: 'Se connecter et obtenir un jeton JWT' })
  @ApiCreatedResponse({
    description: 'Le jeton a été créé.',
    type: TokenResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'Les données sont invalides (courriel ou mot de passe).',
    type: ProblemDetailsDto,
  })
  @ApiUnauthorizedResponse({
    description: 'Courriel ou mot de passe invalide.',
    type: ProblemDetailsDto,
  })
  @ApiTooManyRequestsResponse({
    description: 'Trop de tentatives de connexion. Réessayez plus tard.',
    type: ProblemDetailsDto,
    headers: {
      'Retry-After': {
        description: 'Nombre de secondes à attendre avant de réessayer',
        schema: { type: 'integer', example: 60 },
      },
    },
  })
  createToken(@Body() dto: CreateTokenDto): Promise<TokenResponseDto> {
    return this.authService.createToken(dto);
  }
}
