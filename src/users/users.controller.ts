import { Body, Controller, Get, Post, Res } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { ProblemDetailsDto } from '../common/dto/problem-details.dto';
import { REGISTRATION_THROTTLE } from '../config/security.config';
import { CreateUserDto } from './dto/create-user.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@Controller({ path: 'users', version: '1' })
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @Public()
  @Throttle(REGISTRATION_THROTTLE)
  @ApiOperation({ summary: 'Créer un compte utilisateur' })
  @ApiCreatedResponse({
    description: 'Le compte a été créé avec le rôle « user ».',
    type: UserResponseDto,
    headers: {
      Location: {
        description: 'URL du compte créé',
        schema: {
          type: 'string',
          example: '/api/v1/users/6740f1a2b3c4d5e6f7a8b9c0',
        },
      },
    },
  })
  @ApiBadRequestResponse({
    description:
      'Les données sont invalides (courriel, mot de passe ou champ non permis comme role).',
    type: ProblemDetailsDto,
  })
  @ApiConflictResponse({
    description: 'Cette adresse courriel est déjà utilisée.',
    type: ProblemDetailsDto,
    example: {
      type: 'about:blank',
      title: "Conflit avec l'état actuel",
      status: 409,
      detail: 'Cette adresse courriel est déjà utilisée.',
      instance: '/api/v1/users',
    },
  })
  @ApiTooManyRequestsResponse({
    description: 'Trop de créations de compte. Réessayez plus tard.',
    type: ProblemDetailsDto,
    headers: {
      'Retry-After': {
        description: 'Nombre de secondes à attendre avant de réessayer',
        schema: { type: 'integer', example: 3600 },
      },
    },
  })
  async create(
    @Body() dto: CreateUserDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<UserResponseDto> {
    const user = await this.usersService.create(dto);
    response.location(`/api/v1/users/${user.id}`);
    return user;
  }

  @Get('me')
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: "Consulter le profil de l'utilisateur connecté" })
  @ApiOkResponse({
    description: "Le profil de l'utilisateur connecté.",
    type: UserResponseDto,
  })
  @ApiUnauthorizedResponse({
    description: 'Jeton manquant, invalide ou expiré.',
    type: ProblemDetailsDto,
  })
  @ApiNotFoundResponse({
    description: "Le compte n'existe plus.",
    type: ProblemDetailsDto,
  })
  findMe(@CurrentUser() user: AuthenticatedUser): Promise<UserResponseDto> {
    return this.usersService.findById(user.userId);
  }
}
