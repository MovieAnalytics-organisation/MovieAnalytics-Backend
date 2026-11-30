import { Injectable } from '@nestjs/common';
import { QueryMoviesDto } from './dto/query-movies.dto';

@Injectable()
export class MoviesService {
  findAll(query: QueryMoviesDto) {

    //a completer
    
    return { query };
  }
}