
import json
import sys

print("Démarrage du pipeline Python")

# Ce script est un test : aucun film n'est traité
counts = {
    "fetched": 0,
    "inserted": 0,
    "updated": 0,
    "rejected": 0,
}

print("Test du pipeline réussi")

# Communiquer les volumes à NestJS
print("PIPELINE_COUNTS=" + json.dumps(counts), flush=True)

sys.exit(0)
