import { Body, Controller, Post, Res } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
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
  })
  async create(
    @Body() dto: CreateUserDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<UserResponseDto> {
    const user = await this.usersService.create(dto);
    response.location(`/api/v1/users/${user.id}`);
    return user;
  }
}
