import { ApiProperty } from '@nestjs/swagger';
import { ROLES } from '../schemas/user.schema';
import type { Role } from '../schemas/user.schema';

export class UserResponseDto {
  @ApiProperty({
    description: 'Identifiant du compte',
    example: '6740f1a2b3c4d5e6f7a8b9c0',
  })
  id: string;

  @ApiProperty({
    description: 'Adresse courriel du compte',
    example: 'marie.tremblay@exemple.com',
  })
  email: string;

  @ApiProperty({
    description: 'Rôle du compte',
    enum: ROLES,
    example: 'user',
  })
  role: Role;

  @ApiProperty({
    description: 'Date de création du compte (ISO 8601, UTC)',
    type: String,
    format: 'date-time',
    example: '2026-11-30T15:00:00.000Z',
  })
  createdAt: Date;
}
