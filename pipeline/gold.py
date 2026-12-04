import os
import pandas as pd
from pymongo import MongoClient
from datetime import datetime, timezone

mongo_uri = os.getenv("MONGODB_URI")

client = MongoClient(mongo_uri)
db = client["bookmymovie"]

silver = db["movies_silver"]
gold_genres = db["gold_genres"]
gold_languages = db["gold_languages"]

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
