export declare const MOVIE_SORT_FIELDS: readonly ["popularity", "voteAverage", "voteCount", "releaseDate"];
export declare class QueryMoviesDto {
    page: number;
    limit: number;
    q?: string;
    genre?: string;
    language?: string;
    year?: number;
    minRating?: number;
    minVotes?: number;
    sort: string;
}
