import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

// ----- GET /stats/genres -----

export const GENRE_SORT_FIELDS = ['averageRating', 'movieCount'] as const;
export type GenreSortField = (typeof GENRE_SORT_FIELDS)[number];

export class QueryGenreStatsDto {
  @ApiPropertyOptional({
    description:
      'Tri décroissant : averageRating (genres les mieux notés) ou movieCount (genres les plus représentés)',
    enum: GENRE_SORT_FIELDS,
    default: 'averageRating',
  })
  @IsOptional()
  @IsIn(GENRE_SORT_FIELDS)
  sortBy: GenreSortField = 'averageRating';
}

// ----- GET /stats/languages -----

export const LANGUAGE_SORT_FIELDS = [
  'wellRatedCount',
  'percentage',
  'movieCount',
] as const;
export type LanguageSortField = (typeof LANGUAGE_SORT_FIELDS)[number];

export class QueryLanguageStatsDto {
  @ApiPropertyOptional({
    description:
      'Tri décroissant : wellRatedCount (nombre de films bien notés), percentage (part de films bien notés) ou movieCount',
    enum: LANGUAGE_SORT_FIELDS,
    default: 'wellRatedCount',
  })
  @IsOptional()
  @IsIn(LANGUAGE_SORT_FIELDS)
  sortBy: LanguageSortField = 'wellRatedCount';

  @ApiPropertyOptional({
    description: 'Nombre de langues à retourner',
    example: 10,
    minimum: 1,
    maximum: 200,
    default: 10,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit: number = 10;

  @ApiPropertyOptional({
    description:
      'Nombre minimal de films pour qu’une langue soit retenue (évite les langues avec 1 seul film à 100 %)',
    example: 100,
    minimum: 0,
    default: 0,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minMovies: number = 0;
}

// ----- GET /stats/popularity-rating -----

export class QueryPopularityRatingDto {
  @ApiPropertyOptional({
    description:
      'Genre (ex. « Drame »). Sans ce paramètre, la corrélation porte sur tous les films.',
    example: 'Drame',
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  genre?: string;
}