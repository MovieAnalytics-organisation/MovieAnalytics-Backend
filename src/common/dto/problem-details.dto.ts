import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ProblemDetailsDto {
  @ApiProperty({
    description: "Identifiant du type d'erreur",
    example: 'about:blank',
  })
  type: string;

  @ApiProperty({
    description: "Titre court de l'erreur",
    example: 'Requête invalide',
  })
  title: string;

  @ApiProperty({ description: 'Code de statut HTTP', example: 400 })
  status: number;

  @ApiProperty({
    description: "Explication de l'erreur",
    example: 'Les données envoyées sont invalides.',
  })
  detail: string;

  @ApiProperty({
    description: 'Chemin de la requête',
    example: '/api/v1/users',
  })
  instance: string;

  @ApiPropertyOptional({
    description: 'Liste des erreurs de validation',
    type: [String],
    example: ["L'adresse courriel est invalide."],
  })
  errors?: string[];
}
