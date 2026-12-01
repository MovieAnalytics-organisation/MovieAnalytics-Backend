import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { QueryMoviesDto } from './dto/query-movies.dto';
import { MovieSilver } from './schemas/movie-silver.schema';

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
      this.movieModel.find(filter).sort(sortOrder).skip(skip).limit(limit).lean(),
      this.movieModel.countDocuments(filter),
      this.movieModel.findOne().sort({ updatedAt: -1 }).select('updatedAt').lean(),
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
    const movie = await this.movieModel.findById(tmdbId).lean();

    if (!movie) {
      throw new NotFoundException(`Aucun film avec l'identifiant TMDB ${tmdbId}.`);
    }

    return this.toResponse(movie);
  }

  private buildFilter(query: QueryMoviesDto): Record<string, unknown> {
    const filter: Record<string, unknown> = {};

    if (query.q) filter.$text = { $search: query.q };
    if (query.genre) filter.genres = query.genre;
    if (query.language) filter.language = query.language;
    if (query.year !== undefined) filter.year = query.year;
    if (query.minRating !== undefined) filter.voteAverage = { $gte: query.minRating };
    if (query.minVotes !== undefined) filter.voteCount = { $gte: query.minVotes };

    return filter;
  }

  private buildSort(sort: string): Record<string, 1 | -1> {
    const direction = sort.startsWith('-') ? -1 : 1;
    const field = sort.replace(/^-/, '');

    return { [field]: direction, _id: 1 };
  }

  private toResponse(movie: Record<string, any>) {
    const { _id, ...rest } = movie;
    return { tmdbId: _id, ...rest };
  }
}