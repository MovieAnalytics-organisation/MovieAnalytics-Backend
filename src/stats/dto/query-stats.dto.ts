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

// ----- GET /stats/kpis -----

export class QueryKpisDto {
  @ApiPropertyOptional({
    description: 'Genre du film',
    example: 'Action',
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  genre?: string;

  @ApiPropertyOptional({
    description: 'Langue originale du film',
    example: 'fr',
  })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  language?: string;

  @ApiPropertyOptional({
    description: 'Nombre minimal de films par langue',
    example: 100,
    default: 0,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minMovies: number = 0;
}

// ----- GET /stats/genres -----

export const GENRE_SORT_FIELDS = ['averageRating', 'movieCount'] as const;
export type GenreSortField = (typeof GENRE_SORT_FIELDS)[number];

export class QueryGenreStatsDto extends QueryKpisDto {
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

export class QueryLanguageStatsDto extends QueryKpisDto {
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
}

// ----- GET /stats/popularity-rating -----

export class QueryPopularityRatingDto extends QueryKpisDto {}
