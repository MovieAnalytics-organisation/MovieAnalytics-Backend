import requests
import os
import time
from pymongo import MongoClient
from datetime import datetime, timezone

api_key = os.getenv("TMDB_API_KEY")
mongo_uri = os.getenv("MONGODB_URI")

client = MongoClient(mongo_uri)
db = client["bookmymovie"]
collection = db["bronze"]

url = "https://api.themoviedb.org/3/discover/movie"

films = []

for year in range(1990, 2026):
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

            total_pages = min(data["total_pages"], 500)

            films.extend(data["results"])
            for film in data["results"]:
                document = {
                    "type": "movie",
                    "raw": film,
                    "fetchedAt": datetime.now(timezone.utc),
                    "runId": None
                }

                collection.update_one(
                    {"_id": film["id"], "type": "movie"},
                    {"$set": document},
                    upsert=True
                )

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
            break

print("Nombre de films récupérés :", len(films))

film_ids = set(film["id"] for film in films)

print("Nombre de films distincts :", len(film_ids))
print("Nombre de doublons :", len(films) - len(film_ids))
print("Nombre de films dans MongoDB :", collection.count_documents({"type": "movie"}))
