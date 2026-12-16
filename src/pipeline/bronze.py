import requests
import os
import time
import json
from pymongo import MongoClient
from datetime import datetime, timezone

api_key = os.getenv("TMDB_API_KEY")
mongo_uri = os.getenv("MONGODB_URI")

client = MongoClient(mongo_uri)
db = client["bookmymovie"]
collection = db["bronze"]

url = "https://api.themoviedb.org/3/discover/movie"

films = []

inserted = 0
updated = 0

mode = os.getenv("PIPELINE_MODE", "full")

run_id = os.getenv("PIPELINE_RUN_ID")

if mode == "quick":
    if run_id is None:
        raise Exception("Identifiant de collecte manquant")

annee_debut = 1990
annee_fin = 2025
max_pages = 500

if mode == "quick":
    annee_debut = datetime.now(timezone.utc).year
    annee_fin = annee_debut
    max_pages = 5

for year in range(annee_debut, annee_fin + 1):
    page = 1
    total_pages = 1
    tentatives = 0

    while page <= total_pages:
        params = {
            "api_key": api_key,
            "language": "fr-CA",
            "primary_release_year": year,
            "page": page
        }

        response = requests.get(url, params=params, timeout=30)

        if response.status_code == 200:
            tentatives = 0
            data = response.json()

            total_pages = min(data["total_pages"], max_pages)

            films.extend(data["results"])
            for film in data["results"]:
                document = {
                    "type": "movie",
                    "raw": film,
                    "fetchedAt": datetime.now(timezone.utc),
                    "runId": run_id
                }

                resultat = collection.update_one(
                    {"_id": film["id"], "type": "movie"},
                    {"$set": document},
                    upsert=True
                )

                if resultat.upserted_id is not None:
                    inserted += 1
                elif resultat.modified_count > 0:
                    updated += 1

            print(year, page)
            
            page += 1
            time.sleep(0.3)

        elif response.status_code == 429:
            tentatives += 1

            if tentatives >= 3:
                raise Exception("Limite de requêtes atteinte")

            print("Trop de requêtes, nouvelle tentative dans 10 secondes")
            time.sleep(10)

        else:
            print("Erreur :", response.status_code)
            raise Exception("Erreur lors de la collecte")

print("Nombre de films récupérés :", len(films))

film_ids = set(film["id"] for film in films)

print("Nombre de films distincts :", len(film_ids))
print("Nombre de doublons :", len(films) - len(film_ids))
print("Nombre de films dans MongoDB :", collection.count_documents({"type": "movie"}))

counts = {
    "fetched": len(films),
    "inserted": inserted,
    "updated": updated,
    "rejected": 0
}

print("PIPELINE_COUNTS=" + json.dumps(counts))
