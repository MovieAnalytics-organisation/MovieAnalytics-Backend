import { ApiProperty } from '@nestjs/swagger';

export class TokenResponseDto {
  @ApiProperty({
    description: "Jeton JWT à envoyer dans l'en-tête Authorization",
    example:
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI2NzQwZjFhMmIzYzRkNWU2ZjdhOGI5YzAiLCJyb2xlIjoidXNlciJ9.signature',
  })
  accessToken: string;

  @ApiProperty({
    description: 'Type de jeton',
    example: 'Bearer',
  })
  tokenType: 'Bearer';

  @ApiProperty({
    description: 'Durée de validité du jeton, en secondes',
    example: 3600,
  })
  expiresIn: number;
}
