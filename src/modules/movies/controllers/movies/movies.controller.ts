import { Controller, Get, Param, Body, Post } from '@nestjs/common';
import { MoviesService } from '../../services/movies/movies.service';
import { CreateMovieDto } from '../../dto/create-movie.dto/create-movie.dto';
import { Public } from '../../../../common/decorators/public.decorator';
import { Roles } from '../../../../common/decorators/roles.decorator';

@Controller('movies')
export class MoviesController {
    constructor(
        private readonly movieService: MoviesService,
    ) {}

    @Public()
    @Get()
    findAll() {
        return this.movieService.findAll();
    }

    @Public()
    @Get(':id')
    findOne(@Param('id') id: string) {
        return this.movieService.findOne(id);
    }

    @Roles('admin')
    @Post()
    create(@Body() dto: CreateMovieDto) {
        return this.movieService.create(dto);
    }
}
