import os
import requests
import pandas as pd
from pymongo import MongoClient, UpdateOne
from datetime import datetime, timezone

api_key = os.getenv("TMDB_API_KEY")
mongo_uri = os.getenv("MONGODB_URI")

client = MongoClient(mongo_uri)
db = client["bookmymovie"]

bronze = db["bronze"]
silver = db["silver"]

TAILLE_LOT = 1000

mode = os.getenv("PIPELINE_MODE", "full")
run_id = os.getenv("PIPELINE_RUN_ID")

if mode == "quick":
    if run_id is None:
        raise Exception("Identifiant de collecte manquant")

    films = list(bronze.find({"type": "movie", "runId": run_id}))
else:
    films = list(bronze.find({"type": "movie"}))


if len(films) == 0:
    raise Exception("Aucun film à traiter")

df = pd.DataFrame([film["raw"] for film in films])


print("Nombre de films recuperes :", len(df))
print("Valeurs manquantes :")
print(df.isnull().sum())
print("Nombre de doublons :", df.duplicated(subset=["id"]).sum())


df = df.drop_duplicates(subset=["id"])
df = df.dropna(subset=["id", "title"])
df["title"] = df["title"].str.strip()
df = df[df["title"] != ""]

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


def remplacer_manquant(valeur):
    if isinstance(valeur, list):
        return valeur

    return None if pd.isna(valeur) else valeur


films_manuels = silver.find({"type": "movie", "isManual": True}, {"_id": 1})
ids_manuels = set(film["_id"] for film in films_manuels)

print("Nombre de films manuels gardes :", len(ids_manuels))

operations = []

for film in df.to_dict("records"):
    if film["id"] in ids_manuels:
        continue

    document = {
        "_id": film["id"],
        "type": "movie",
        "title": film["title"],
        "releaseDate": film["release_date"],
        "year": film["year"],
        "decade": film["decade"],
        "genres": film["genres"],
        "language": film["original_language"],
        "voteAverage": film["vote_average"],
        "voteCount": film["vote_count"],
        "popularity": film["popularity"],
        "posterPath": film["poster_path"],
        "updatedAt": datetime.now(timezone.utc)
    }

    document = {
        champ: remplacer_manquant(valeur)
        for champ, valeur in document.items()
    }

    operations.append(UpdateOne(
        {"_id": film["id"], "type": "movie"},
        {"$set": document},
        upsert=True
    ))

    if len(operations) == TAILLE_LOT:
        silver.bulk_write(operations, ordered=False)
        operations = []

if operations:
    silver.bulk_write(operations, ordered=False)

print("Nombre de films dans Silver :", silver.count_documents({"type": "movie"}))
