import os
import pandas as pd
from pymongo import MongoClient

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