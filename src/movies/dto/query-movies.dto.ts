import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const MOVIE_SORT_FIELDS = [
  'popularity',
  'voteAverage',
  'voteCount',
  'releaseDate',
] as const;

const SORT_VALUES = MOVIE_SORT_FIELDS.flatMap((field) => [field, `-${field}`]);

export class QueryMoviesDto {
  @ApiPropertyOptional({
    description: 'Numéro de page',
    example: 1,
    minimum: 1,
    default: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({
    description: 'Nombre de films par page',
    example: 20,
    minimum: 1,
    maximum: 100,
    default: 20,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;

  @ApiPropertyOptional({
    description: 'Recherche dans le titre',
    example: 'iron man',
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({
    description: 'Genre (en français, comme fourni par TMDB)',
    example: 'Action',
    maxLength: 50,
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  genre?: string;

  @ApiPropertyOptional({
    description: 'Langue originale (code ISO 639-1)',
    example: 'fr',
  })
  @IsOptional()
  @Matches(/^[a-z]{2}$/, {
    message: 'language doit être un code ISO 639-1 de 2 lettres minuscules',
  })
  language?: string;

  @ApiPropertyOptional({
    description: 'Année de sortie',
    example: 2008,
    minimum: 1874,
    maximum: 2100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1874)
  @Max(2100)
  year?: number;

  @ApiPropertyOptional({
    description: 'Note moyenne minimale (0 à 10)',
    example: 7,
    minimum: 0,
    maximum: 10,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(10)
  minRating?: number;

  @ApiPropertyOptional({
    description: 'Nombre minimal de votes',
    example: 100,
    minimum: 0,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minVotes?: number;

  @ApiPropertyOptional({
    description: 'Tri (préfixe - = décroissant)',
    enum: SORT_VALUES,
    default: '-popularity',
  })
  @IsOptional()
  @IsIn(SORT_VALUES)
  sort: string = '-popularity';
}
