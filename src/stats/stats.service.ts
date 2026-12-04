import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { GoldDecade } from './schemas/gold-decade.schema';
import { GoldGenre } from './schemas/gold-genre.schema';
import { GoldKpis } from './schemas/gold-kpis.schema';
import { GoldRoi } from './schemas/gold-roi.schema';

@Injectable()
export class StatsService {
  constructor(
    @InjectModel(GoldKpis.name) private readonly kpisModel: Model<GoldKpis>,
    @InjectModel(GoldGenre.name) private readonly genreModel: Model<GoldGenre>,
    @InjectModel(GoldRoi.name) private readonly roiModel: Model<GoldRoi>,
    @InjectModel(GoldDecade.name)
    private readonly decadeModel: Model<GoldDecade>,
  ) {}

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

  async getGenres() {
    const [data, updatedAt] = await Promise.all([
      this.genreModel.find().sort({ averageRating: -1 }).select('-_id').lean(),
      this.getLastUpdate(),
    ]);
    return { data, updatedAt };
  }

  async getRoi() {
    const [data, updatedAt] = await Promise.all([
      this.roiModel.find().sort({ medianRoi: -1 }).select('-_id').lean(),
      this.getLastUpdate(),
    ]);
    return { data, updatedAt };
  }

  async getDecades() {
    const [data, updatedAt] = await Promise.all([
      this.decadeModel.find().sort({ decade: 1 }).select('-_id').lean(),
      this.getLastUpdate(),
    ]);
    return { data, updatedAt };
  }

  private async getLastUpdate(): Promise<Date | null> {
    const kpis = await this.kpisModel
      .findOne()
      .sort({ updatedAt: -1 })
      .select('updatedAt')
      .lean();
    return kpis?.updatedAt ?? null;
  }
}
