import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  QueryGenreStatsDto,
  QueryLanguageStatsDto,
  QueryPopularityRatingDto,
  QueryKpisDto,
} from './dto/query-stats.dto';
import { GoldGenre } from './schemas/gold-genre.schema';
import { GoldKpis } from './schemas/gold-kpis.schema';
import { GoldLanguage } from './schemas/gold-language.schema';
import { GoldPopularityRating } from './schemas/gold-popularity-rating.schema';
import { MovieSilver } from '../movies/schemas/movie-silver.schema';

@Injectable()
export class StatsService {
  constructor(
    @InjectModel(GoldKpis.name) private readonly kpisModel: Model<GoldKpis>,
    @InjectModel(GoldGenre.name) private readonly genreModel: Model<GoldGenre>,
    @InjectModel(GoldLanguage.name)
    private readonly languageModel: Model<GoldLanguage>,
    @InjectModel(GoldPopularityRating.name)
    private readonly popularityRatingModel: Model<GoldPopularityRating>,
    @InjectModel(MovieSilver.name)
    private readonly movieSilverModel: Model<MovieSilver>,
  ) {}

  // Indicateurs du tableau de bord (cartes en haut de page)
  async getKpis(query: QueryKpisDto) {
    const kpis = await this.kpisModel
      .findOne()
      .sort({ updatedAt: -1 })
      .select('-_id')
      .lean();

    if (!kpis) {
      throw new NotFoundException(
        'Les indicateurs ne sont pas encore calculés. Lancez le pipeline.',
      );
    }

    if (!query.genre) {
      if (!query.language) {
        if (!query.minMovies) {
          return kpis;
        }
      }
    }

    const filter = await this.buildFilter(query);

    const totalMovies = await this.movieSilverModel.countDocuments(filter);
    const results = await this.movieSilverModel.aggregate([
      {
        $match: filter,
      },
      {
        $match: {
          voteCount: { $gte: 100 },
          voteAverage: { $gte: 0, $lte: 10 },
        },
      },
      {
        $group: {
          _id: null,
          ratedMovies: { $sum: 1 },
          averageRating: { $avg: '$voteAverage' },
        },
      },
    ]);

    let ratedMovies = 0;
    let averageRating: number | null = null;

    if (results.length > 0) {
      ratedMovies = results[0].ratedMovies;
      averageRating = Math.round(results[0].averageRating * 100) / 100;
    }

    kpis.totalMovies = totalMovies;
    kpis.ratedMovies = ratedMovies;
    kpis.averageRating = averageRating;

    return kpis;
  }

  // Questions 1 et 3 : genres les plus représentés / les mieux notés
  async getGenres(query: QueryGenreStatsDto) {
    let hasFilters = false;

    if (query.genre) {
      hasFilters = true;
    }

    if (query.language) {
      hasFilters = true;
    }

    if (query.minMovies > 0) {
      hasFilters = true;
    }

    if (hasFilters) {
      const filter = await this.buildFilter(query);

      const data = await this.movieSilverModel.aggregate([
        { $match: filter },
        { $unwind: '$genres' },
        {
          $group: {
            _id: '$genres',
            movieCount: { $sum: 1 },
          },
        },
        {
          $project: {
            _id: 0,
            genre: '$_id',
            movieCount: 1,
          },
        },
        { $sort: { movieCount: -1, genre: 1 } },
      ]);

      const ratings = await this.movieSilverModel.aggregate([
        { $match: filter },
        {
          $match: {
            voteCount: { $gte: 100 },
            voteAverage: { $type: 'number' },
          },
        },
        { $unwind: '$genres' },
        {
          $group: {
            _id: '$genres',
            averageRating: { $avg: '$voteAverage' },
            ratedMovieCount: { $sum: 1 },
          },
        },
      ]);

      data.forEach(genre => {
        const rating = ratings.find(
          item => item._id === genre.genre,
        );

        genre.averageRating = null;
        genre.ratedMovieCount = 0;
        genre.minVotes = 100;

        if (rating) {
          genre.averageRating =
            Math.round(rating.averageRating * 100) / 100;
          genre.ratedMovieCount = rating.ratedMovieCount;
        }
      });
      
      const updatedAt = await this.getLastUpdate();

      return { data, updatedAt };
    }

    const [data, updatedAt] = await Promise.all([
      this.genreModel
        .find()
        .sort({ [query.sortBy]: -1, genre: 1 })
        .select('-_id')
        .lean(),
      this.getLastUpdate(),
    ]);
    return { data, updatedAt };
  }

  // Question 2 : langues avec le plus de films bien notés
  async getLanguages(query: QueryLanguageStatsDto) {
    const { sortBy, limit, minMovies } = query;

    let hasFilters = false;

    if (query.genre) {
      hasFilters = true;
    }

    if (query.language) {
      hasFilters = true;
    }

    if (hasFilters) {
      const filter = await this.buildFilter(query);

      const data = await this.movieSilverModel.aggregate([
        { $match: filter },
        {
          $group: {
            _id: '$language',
            movieCount: { $sum: 1 },
          },
        },
        {
          $project: {
            _id: 0,
            language: '$_id',
            movieCount: 1,
          },
        },
      ]);

      const ratings = await this.movieSilverModel.aggregate([
        { $match: filter },
        {
          $match: {
            voteAverage: { $gte: 7 },
            voteCount: { $gte: 50 },
          },
        },
        {
          $group: {
            _id: '$language',
            wellRatedCount: { $sum: 1 },
          },
        },
      ]);

      data.forEach(language => {
        const rating = ratings.find(
          item => item._id === language.language,
        );

        language.wellRatedCount = 0;

        if (rating) {
          language.wellRatedCount = rating.wellRatedCount;
        }

        language.percentage =
          (language.wellRatedCount / language.movieCount) * 100;
      });

      data.sort((a, b) => b[sortBy] - a[sortBy]);

      const updatedAt = await this.getLastUpdate();

      return { data: data.slice(0, limit), updatedAt };
    }

    const [data, updatedAt] = await Promise.all([
      this.languageModel
        .find({ movieCount: { $gte: minMovies } })
        .sort({ [sortBy]: -1, language: 1 })
        .limit(limit)
        .select('-_id')
        .lean(),
      this.getLastUpdate(),
    ]);
    return { data, updatedAt };
  }

  // Question 4 : relation popularité / note
  async getPopularityRating(query: QueryPopularityRatingDto) {
    const genre = query.genre ?? null;

    let hasFilters = false;

    if (query.language) {
      hasFilters = true;
    }

    if (query.minMovies > 0) {
      hasFilters = true;
    }

    if (hasFilters) {
      const filter = await this.buildFilter(query);

      const conditions = {
        voteCount: { $gte: 100 },
        voteAverage: { $gte: 0, $lte: 10 },
        popularity: { $gte: 0, $lte: Number.MAX_VALUE },
      };

      const data = await this.movieSilverModel.aggregate([
        { $match: filter },
        { $match: conditions },
        { $sample: { size: 2000 } },
        {
          $project: {
            _id: 0,
            tmdbId: '$_id',
            title: 1,
            popularity: 1,
            voteAverage: 1,
          },
        },
      ]);

      const n = await this.movieSilverModel.countDocuments({
        $and: [filter, conditions],
      });

      return {
        genre,
        minVotes: 100,
        maxSampleSize: 2000,
        correlation: {
          pearson: null,
          spearman: null,
          n,
        },
        data,
        updatedAt: await this.getLastUpdate(),
      };
    }

    const result = await this.popularityRatingModel
      .findOne({ genre })
      .select('-_id')
      .lean();

    if (!result) {
      throw new NotFoundException(
        genre
          ? `Aucune donnée popularité/note pour le genre « ${genre} ».`
          : 'Les données popularité/note ne sont pas encore calculées. Lancez le pipeline.',
      );
    }

    return result;
  }

  // Construction des filtres du tableau de bord
  private async buildFilter(query: QueryKpisDto) {
    const filter: {
      genres?: string;
      language?: string | { $in: string[] };
    } = {};

    if (query.genre) {
      filter.genres = query.genre;
    }

    if (query.language) {
      filter.language = query.language;
    }

    if (query.minMovies > 0) {
      const results = await this.languageModel
        .find({ movieCount: { $gte: query.minMovies } })
        .lean();

      const languages = results.map(l => l.language);

      if (query.language) {
        if (!languages.includes(query.language)) {
          filter.language = { $in: [] };
        }
      } else {
        filter.language = { $in: languages };
      }
    }

    return filter;
  }

  // Date du dernier calcul Gold (gold_languages n'a pas de date à lui)
  private async getLastUpdate(): Promise<Date | null> {
    const kpis = await this.kpisModel
      .findOne()
      .sort({ updatedAt: -1 })
      .select('updatedAt')
      .lean();
    return kpis?.updatedAt ?? null;
  }
}