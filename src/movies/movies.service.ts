import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { QueryMoviesDto } from './dto/query-movies.dto';
import { MovieSilver } from './schemas/movie-silver.schema';
import { CreateMovieDto } from './dto/create-movie.dto';
import { UpdateMovieDto } from './dto/update-movie.dto';

@Injectable()
export class MoviesService {
  constructor(
    @InjectModel(MovieSilver.name)
    private readonly movieModel: Model<MovieSilver>,
  ) {}

  async findAll(query: QueryMoviesDto) {
    const { page, limit, sort } = query;
    const filter = this.buildFilter(query);
    const sortOrder = this.buildSort(sort);
    const skip = (page - 1) * limit;

    const [movies, total, latest] = await Promise.all([
      this.movieModel
        .find(filter)
        .sort(sortOrder)
        .skip(skip)
        .limit(limit)
        .lean(),
      this.movieModel.countDocuments(filter),
      this.movieModel
        .findOne({ type: 'movie' })
        .sort({ updatedAt: -1 })
        .select('updatedAt')
        .lean(),
    ]);

    return {
      data: movies.map((movie) => this.toResponse(movie)),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        updatedAt: latest?.updatedAt ?? null,
      },
    };
  }

  async findOne(tmdbId: number) {
    const movie = await this.movieModel
      .findOne({ _id: tmdbId, type: 'movie' })
      .lean();

    if (!movie) {
      throw new NotFoundException(
        `Aucun film avec l'identifiant TMDB ${tmdbId}.`,
      );
    }

    return this.toResponse(movie);
  }

  private buildFilter(query: QueryMoviesDto): Record<string, unknown> {
    const filter: Record<string, unknown> = { type: 'movie' };

    if (query.q) filter.$text = { $search: query.q };
    if (query.genre) filter.genres = query.genre;
    if (query.language) filter.language = query.language;
    if (query.year !== undefined) filter.year = query.year;
    if (query.minRating !== undefined)
      filter.voteAverage = { $gte: query.minRating };
    if (query.minVotes !== undefined)
      filter.voteCount = { $gte: query.minVotes };

    return filter;
  }

  private buildSort(sort: string): Record<string, 1 | -1> {
    const direction = sort.startsWith('-') ? -1 : 1;
    const field = sort.replace(/^-/, '');

    return { [field]: direction, _id: 1 };
  }

  private toResponse(movie: Record<string, any>) {
    const { _id, type: _type, ...rest } = movie;
    return { tmdbId: _id, ...rest };
  }

  async create(dto: CreateMovieDto) {
    const { tmdbId, releaseDate, ...rest } = dto;
    const date = releaseDate ? new Date(releaseDate) : null;

    try {
      const created = await this.movieModel.create({
        _id: tmdbId,
        type: 'movie',
        ...rest,
        releaseDate: date,
        year: date ? date.getUTCFullYear() : null,
        isManual: true,
        updatedAt: new Date(),
      });
      return this.toResponse(created.toObject());
    } catch (error) {
      if (this.isDuplicateKeyError(error)) {
        throw new ConflictException(
          `Un film avec l'identifiant TMDB ${tmdbId} existe déjà.`,
        );
      }
      throw error;
    }
  }

  async update(tmdbId: number, dto: UpdateMovieDto) {
    const { releaseDate, ...rest } = dto;
    const changes: Record<string, unknown> = {
      ...rest,
      isManual: true,
      updatedAt: new Date(),
    };

    if (releaseDate !== undefined) {
      const date = new Date(releaseDate);
      changes.releaseDate = date;
      changes.year = date.getUTCFullYear();
    }

    const updated = await this.movieModel
      .findOneAndUpdate(
        { _id: tmdbId, type: 'movie' },
        { $set: changes },
        { returnDocument: 'after', runValidators: true },
      )
      .lean();

    if (!updated) {
      throw new NotFoundException(
        `Aucun film avec l'identifiant TMDB ${tmdbId}.`,
      );
    }

    return this.toResponse(updated);
  }

  async remove(tmdbId: number): Promise<void> {
    const result = await this.movieModel.deleteOne({
      _id: tmdbId,
      type: 'movie',
    });

    if (result.deletedCount === 0) {
      throw new NotFoundException(
        `Aucun film avec l'identifiant TMDB ${tmdbId}.`,
      );
    }
  }

  private isDuplicateKeyError(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      (error as { code?: number }).code === 11000
    );
  }
}
