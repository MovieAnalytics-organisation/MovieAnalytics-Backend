import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  QueryGenreStatsDto,
  QueryLanguageStatsDto,
  QueryPopularityRatingDto,
} from './dto/query-stats.dto';
import { GoldGenre } from './schemas/gold-genre.schema';
import { GoldKpis } from './schemas/gold-kpis.schema';
import { GoldLanguage } from './schemas/gold-language.schema';
import { GoldPopularityRating } from './schemas/gold-popularity-rating.schema';

@Injectable()
export class StatsService {
  constructor(
    @InjectModel(GoldKpis.name) private readonly kpisModel: Model<GoldKpis>,
    @InjectModel(GoldGenre.name) private readonly genreModel: Model<GoldGenre>,
    @InjectModel(GoldLanguage.name)
    private readonly languageModel: Model<GoldLanguage>,
    @InjectModel(GoldPopularityRating.name)
    private readonly popularityRatingModel: Model<GoldPopularityRating>,
  ) {}

  // Indicateurs du tableau de bord (cartes en haut de page)
  async getKpis() {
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

    return kpis;
  }

  // Questions 1 et 3 : genres les plus représentés / les mieux notés
  async getGenres(query: QueryGenreStatsDto) {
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

  // Question 4 : relation popularité / note (global ou pour un genre)
  async getPopularityRating(query: QueryPopularityRatingDto) {
    const genre = query.genre ?? null;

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