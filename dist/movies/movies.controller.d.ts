import { QueryMoviesDto } from './dto/query-movies.dto';
import { MoviesService } from './movies.service';
export declare class MoviesController {
    private readonly moviesService;
    constructor(moviesService: MoviesService);
    findAll(query: QueryMoviesDto): {
        query: QueryMoviesDto;
    };
}
