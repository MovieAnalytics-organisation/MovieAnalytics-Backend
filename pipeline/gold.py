import os
import pandas as pd
import numpy as np
from pymongo import MongoClient
from datetime import datetime, timezone

mongo_uri = os.getenv("MONGODB_URI")

client = MongoClient(mongo_uri)
db = client["bookmymovie"]

silver = db["movies_silver"]
gold_genres = db["gold_genres"]
gold_languages = db["gold_languages"]
gold_popularity_rating = db["gold_popularity_rating"]
gold_kpis = db["gold_kpis"]
daily_lists_silver = db["daily_lists_silver"]

films = list(silver.find())

df = pd.DataFrame(films)

print("Nombre de films recuperes :", len(df))
genres = []

for liste_genres in df["genres"]:
    for genre in liste_genres:
        genres.append(genre)

serie_genres = pd.Series(genres)

distribution_genres = serie_genres.value_counts()

print(distribution_genres)


for genre, nombre in distribution_genres.items():
    document = {
        "genre": genre,
        "movieCount": int(nombre)
    }

    gold_genres.update_one(
        {"genre": genre},
        {"$set": document},
        upsert=True
    )

print("Nombre de genres dans Gold :", gold_genres.count_documents({}))

films_bien_notes = df[df["voteAverage"] >= 7]

films_bien_notes = films_bien_notes[films_bien_notes["voteCount"] >= 50]

print("Nombre de films bien notes :", len(films_bien_notes))

distribution_langues = films_bien_notes["language"].value_counts()

print(distribution_langues)

total_langues = df["language"].value_counts()

print(total_langues)


for langue, total in total_langues.items():
    if langue in distribution_langues:
        nombre = distribution_langues[langue]
    else:
        nombre = 0

    pourcentage = (int(nombre) / int(total)) * 100

    document = {
        "language": langue,
        "movieCount": int(total),
        "wellRatedCount": int(nombre),
        "percentage": pourcentage
    }

    gold_languages.update_one(
        {"language": langue},
        {"$set": document},
        upsert=True
    )

print("Nombre de langues dans Gold :", gold_languages.count_documents({}))


MIN_VOTES = 100


df_notes = df[
    ["genres", "voteAverage", "voteCount", "popularity"]
].copy()


for colonne in ["voteAverage", "voteCount", "popularity"]:
    df_notes[colonne] = pd.to_numeric(
        df_notes[colonne], errors="coerce"
    )

df_notes = df_notes.dropna(
    subset=["voteAverage", "voteCount"]
)
df_notes = df_notes[df_notes["voteCount"] >= MIN_VOTES]

df_notes = df_notes.explode("genres")
df_notes = df_notes.dropna(subset=["genres"])


notes_par_genre = df_notes.groupby("genres").agg(
    averageRating=("voteAverage", "mean"),
    medianRating=("voteAverage", "median"),
    ratedMovieCount=("voteAverage", "size"),
    totalVotes=("voteCount", "sum"),
    averagePopularity=("popularity", "mean")
)

print("Notes moyennes par genre :")
print(notes_par_genre)


for genre, stats in notes_par_genre.iterrows():
    document = {
        "averageRating": round(float(stats["averageRating"]), 2),
        "medianRating": round(float(stats["medianRating"]), 2),
        "ratedMovieCount": int(stats["ratedMovieCount"]),
        "totalVotes": int(stats["totalVotes"]),
        "averagePopularity": (
            round(float(stats["averagePopularity"]), 2)
            if pd.notna(stats["averagePopularity"])
            else None
        ),
        "minVotes": MIN_VOTES,
        "updatedAt": datetime.now(timezone.utc)
    }

    gold_genres.update_one(
        {"genre": genre},
        {"$set": document},
        upsert=True
    )

print("Statistiques Q3 enregistrees dans Gold.")



MIN_VOTES_CORRELATION = 100
MAX_SAMPLE_SIZE = 2000


df_corr = df[
    ["_id", "title", "genres", "voteAverage", "voteCount", "popularity"]
].copy()


for colonne in ["voteAverage", "voteCount", "popularity"]:
    df_corr[colonne] = pd.to_numeric(
        df_corr[colonne], errors="coerce"
    )

df_corr = df_corr.dropna(
    subset=["voteAverage", "voteCount", "popularity"]
)


df_corr = df_corr[
    (df_corr["voteCount"] >= MIN_VOTES_CORRELATION)
    & (df_corr["voteAverage"].between(0, 10))
    & (df_corr["popularity"] >= 0)
    & np.isfinite(df_corr["voteAverage"])
    & np.isfinite(df_corr["popularity"])
].copy()


def calculer_pearson(x, y):
    if len(x) < 2:
        return None

    ecart_type_x = np.std(x)
    ecart_type_y = np.std(y)

    if ecart_type_x == 0 or ecart_type_y == 0:
        return None

    covariance = np.mean(
        (x - np.mean(x)) * (y - np.mean(y))
    )

    correlation = covariance / (ecart_type_x * ecart_type_y)

    return round(float(correlation), 4)



def enregistrer_correlation(groupe, genre=None):


    popularite = groupe["popularity"].to_numpy(dtype=float)
    notes = groupe["voteAverage"].to_numpy(dtype=float)


    pearson = calculer_pearson(popularite, notes)


    rangs_popularite = groupe["popularity"].rank().to_numpy()
    rangs_notes = groupe["voteAverage"].rank().to_numpy()

    spearman = calculer_pearson(
        rangs_popularite, rangs_notes
    )


    echantillon = groupe.sample(
        n=min(MAX_SAMPLE_SIZE, len(groupe)),
        random_state=42
    )

    points = []

    for _, film in echantillon.iterrows():
        points.append({
            "tmdbId": int(film["_id"]),
            "title": str(film["title"]),
            "popularity": float(film["popularity"]),
            "voteAverage": float(film["voteAverage"])
        })


    document = {
        "genre": genre,
        "minVotes": MIN_VOTES_CORRELATION,
        "maxSampleSize": MAX_SAMPLE_SIZE,
        "correlation": {
            "pearson": pearson,
            "spearman": spearman,
            "n": int(len(groupe))
        },
        "data": points,
        "updatedAt": datetime.now(timezone.utc)
    }


    gold_popularity_rating.update_one(
        {
            "genre": genre,
            "minVotes": MIN_VOTES_CORRELATION
        },
        {"$set": document},
        upsert=True
    )

    print(
        "Genre :", genre if genre else "Tous",
        "| Films :", len(groupe),
        "| Pearson :", pearson,
        "| Spearman :", spearman
    )



enregistrer_correlation(df_corr)


df_corr["genres"] = df_corr["genres"].apply(
    lambda genres: genres if isinstance(genres, list) else []
)

df_corr_genres = df_corr.explode("genres")
df_corr_genres = df_corr_genres.dropna(subset=["genres"])

for genre, groupe in df_corr_genres.groupby("genres"):
    enregistrer_correlation(groupe, genre)

print("Statistiques Q4 enregistrees dans Gold.")

MIN_VOTES_KPIS = 100
MIN_RATING_KPIS = 7


total_movies = len(df)


df_kpis = df[
    ["language", "voteAverage", "voteCount"]
].copy()


for colonne in ["voteAverage", "voteCount"]:
    df_kpis[colonne] = pd.to_numeric(
        df_kpis[colonne], errors="coerce"
    )

df_kpis = df_kpis.dropna(
    subset=["voteAverage", "voteCount"]
)


films_notes = df_kpis[
    (df_kpis["voteCount"] >= MIN_VOTES_KPIS)
    & (df_kpis["voteAverage"].between(0, 10))
    & np.isfinite(df_kpis["voteAverage"])
]

rated_movies = len(films_notes)


if rated_movies > 0:
    average_rating = round(
        float(np.mean(films_notes["voteAverage"].to_numpy())),
        2
    )
else:
    average_rating = None


if not distribution_genres.empty:
    top_genre = str(distribution_genres.idxmax())
else:
    top_genre = None


# Comparaison equilibree : d'abord les 10 langues avec le plus
# de films admissibles, puis classement selon la proportion bien notee.
# Chaque film admissible a au moins 100 votes.
total_par_langue = films_notes["language"].value_counts()

films_bien_notes_kpis = films_notes[
    films_notes["voteAverage"] >= MIN_RATING_KPIS
]

bien_notes_par_langue = (
    films_bien_notes_kpis["language"].value_counts()
)

if not total_par_langue.empty:
    classement = pd.DataFrame({
        "eligibleCount": total_par_langue,
        "highlyRatedCount": bien_notes_par_langue.reindex(
            total_par_langue.index, fill_value=0
        )
    })

    classement["highlyRatedShare"] = (
        classement["highlyRatedCount"]
        / classement["eligibleCount"]
    )

    # Retenir les 10 langues les plus representees dans les films admissibles.
    classement = classement.sort_values(
        "eligibleCount", ascending=False
    ).head(10)

    # Parmi celles-ci, comparer les proportions de films bien notes.
    classement = classement.sort_values(
        ["highlyRatedShare", "eligibleCount"],
        ascending=[False, False]
    )

    print("Classement equilibre des langues :")
    print(classement)

    top_rated_language = str(classement.index[0])
else:
    top_rated_language = None


derniere_liste = daily_lists_silver.find_one(
    {"list": "now_playing"},
    sort=[("date", -1)]
)

if derniere_liste:
    date_liste = derniere_liste["date"]
    now_playing_count = daily_lists_silver.count_documents({
        "list": "now_playing",
        "date": date_liste
    })
else:
    date_liste = None
    now_playing_count = None


document_kpis = {
    "totalMovies": int(total_movies),
    "ratedMovies": int(rated_movies),
    "averageRating": average_rating,
    "mostRepresentedGenre": top_genre,
    "topRatedLanguage": top_rated_language,
    "topGenre": top_genre,
    "nowPlayingCount": now_playing_count,
    "nowPlayingDate": date_liste,
    "parameters": {
        "minVotes": MIN_VOTES_KPIS,
        "minRating": MIN_RATING_KPIS,
        "topLanguageSelection": "highestShareAmongTop10EligibleLanguages"
    },
    "updatedAt": datetime.now(timezone.utc)
}

gold_kpis.update_one(
    {},
    {"$set": document_kpis},
    upsert=True
)

print("KPIs utilisateur :")
print("Nombre total de films :", total_movies)
print("Films admissibles :", rated_movies)
print("Note moyenne :", average_rating)
print("Genre le plus represente :", top_genre)
print("Langue la mieux notee :", top_rated_language)
print("Films a l'affiche :", now_playing_count)

print("Statistiques KPI enregistrees dans Gold.")
