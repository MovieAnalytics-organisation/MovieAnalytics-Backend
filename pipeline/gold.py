import os
import pandas as pd
from pymongo import MongoClient

mongo_uri = os.getenv("MONGODB_URI")

client = MongoClient(mongo_uri)
db = client["bookmymovie"]

silver = db["movies_silver"]
gold_genres = db["gold_genres"]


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