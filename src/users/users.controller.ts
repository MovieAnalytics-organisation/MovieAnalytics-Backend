import { Body, Controller, Get, Post, Res, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthenticatedUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ProblemDetailsDto } from '../common/dto/problem-details.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@Controller({ path: 'users', version: '1' })
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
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
  async create(
    @Body() dto: CreateUserDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<UserResponseDto> {
    const user = await this.usersService.create(dto);
    response.location(`/api/v1/users/${user.id}`);
    return user;
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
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
