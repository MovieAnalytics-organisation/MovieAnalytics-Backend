import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateMovieDto {
  @ApiProperty({
    description: 'Identifiant TMDB unique',
    example: 1726,
    minimum: 1,
  })
  @IsInt()
  @Min(1)
  tmdbId: number;

  @ApiProperty({
    description: 'Titre du film',
    example: 'Iron Man',
    maxLength: 200,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @ApiPropertyOptional({
    description: 'Date de sortie (AAAA-MM-JJ)',
    example: '2008-04-30',
  })
  @IsOptional()
  @IsDateString()
  releaseDate?: string;

  @ApiPropertyOptional({
    description: 'Genres (en français)',
    example: ['Action', 'Aventure'],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  genres?: string[];

  @ApiPropertyOptional({
    description: 'Langue originale (ISO 639-1)',
    example: 'en',
  })
  @IsOptional()
  @Matches(/^[a-z]{2}$/, {
    message: 'language doit être un code ISO 639-1 de 2 lettres minuscules',
  })
  language?: string;

  @ApiPropertyOptional({
    description: 'Note moyenne (0 à 10)',
    example: 7.7,
    minimum: 0,
    maximum: 10,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  voteAverage?: number;

  @ApiPropertyOptional({
    description: 'Nombre de votes',
    example: 29254,
    minimum: 0,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  voteCount?: number;

  @ApiPropertyOptional({
    description: 'Popularité TMDB',
    example: 85.3,
    minimum: 0,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  popularity?: number;

  @ApiPropertyOptional({
    description: "Chemin de l'affiche TMDB",
    example: '/uZrsDJkn0PPnGc51fQhtCqwPPVM.jpg',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  posterPath?: string;
}
