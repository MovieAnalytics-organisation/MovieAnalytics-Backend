import os
import requests
import pandas as pd
from pymongo import MongoClient
from datetime import datetime, timezone

api_key = os.getenv("TMDB_API_KEY")
mongo_uri = os.getenv("MONGODB_URI")

client = MongoClient(mongo_uri)
db = client["bookmymovie"]

bronze = db["movies_bronze"]
silver = db["movies_silver"]

mode = os.getenv("PIPELINE_MODE", "full")
run_id = os.getenv("PIPELINE_RUN_ID")

if mode == "quick":
    if run_id is None:
        raise Exception("Identifiant de collecte manquant")

    films = list(bronze.find({"runId": run_id}))
else:
    films = list(bronze.find())


if len(films) == 0:
    raise Exception("Aucun film à traiter")

df = pd.DataFrame([film["raw"] for film in films])


print("Nombre de films recuperes :", len(df))
print("Valeurs manquantes :")
print(df.isnull().sum())
print("Nombre de doublons :", df.duplicated(subset=["id"]).sum())


df = df.drop_duplicates(subset=["id"])
df = df.dropna(subset=["id", "title"])

df["release_date"] = pd.to_datetime(df["release_date"], errors="coerce")

df["year"] = df["release_date"].dt.year
df["decade"] = (df["year"] // 10) * 10

print("Nombre de films apres nettoyage :", len(df))

url = "https://api.themoviedb.org/3/genre/movie/list"

params = {
    "api_key": api_key,
    "language": "fr-CA"
}

response = requests.get(url, params=params, timeout=30)

if response.status_code == 200:
    genres = response.json()["genres"]
else:
    raise Exception("Erreur lors de la recuperation des genres")

genres_par_id = {}

for genre in genres:
    genres_par_id[genre["id"]] = genre["name"]


def convertir_genres(ids):
    noms = []

    for id_genre in ids:
        if id_genre in genres_par_id:
            noms.append(genres_par_id[id_genre])

    return noms

df["genres"] = df["genre_ids"].apply(convertir_genres)

for film in df.to_dict("records"):
    document = {
        "_id": film["id"],
        "title": film["title"],
        "releaseDate": None if pd.isna(film["release_date"]) else film["release_date"],
        "year": None if pd.isna(film["year"]) else film["year"],
        "decade": None if pd.isna(film["decade"]) else film["decade"],
        "genres": film["genres"],
        "language": film["original_language"],
        "voteAverage": film["vote_average"],
        "voteCount": film["vote_count"],
        "popularity": film["popularity"],
        "posterPath": film["poster_path"],
        "updatedAt": datetime.now(timezone.utc)
    }

    silver.update_one(
        {"_id": film["id"]},
        {"$set": document},
        upsert=True
    )

print("Nombre de films dans Silver :", silver.count_documents({}))