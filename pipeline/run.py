
import argparse
import importlib.util
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

ETAPES = [
    ("Bronze", ROOT / "src/pipeline/bronze.py"),
    ("Silver", ROOT / "src/pipeline/silver.py"),
    ("Gold", ROOT / "src/pipeline/gold.py"),
]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--check",
        action="store_true",
        help="Verifier les fichiers et dependances sans executer le pipeline",
    )
    args = parser.parse_args()

   
    for nom, chemin in ETAPES:
        if not chemin.is_file():
            print(f"Fichier manquant : {chemin}", file=sys.stderr)
            return 2

    
    dependances = ["requests", "pymongo", "pandas", "numpy"]
    manquantes = [
        module for module in dependances
        if importlib.util.find_spec(module) is None
    ]

    if manquantes:
        print(
            "Dependances manquantes : " + ", ".join(manquantes),
            file=sys.stderr,
        )
        return 1

    if args.check:
        print("Verification reussie : fichiers et dependances disponibles.")
        return 0

    
    if not os.getenv("MONGODB_URI"):
        print("MONGODB_URI manquant.", file=sys.stderr)
        return 1

    if not os.getenv("TMDB_API_KEY"):
        print("TMDB_API_KEY manquant.", file=sys.stderr)
        return 1

    
    for nom, chemin in ETAPES:
        print(f"Demarrage de {nom}...", flush=True)

        resultat = subprocess.run(
            [sys.executable, str(chemin)],
            cwd=ROOT,
            check=False,
        )

        if resultat.returncode != 0:
            print(
                f"Echec de {nom} : code {resultat.returncode}",
                file=sys.stderr,
            )
            return resultat.returncode

        print(f"{nom} termine avec succes.", flush=True)

    print("Pipeline complet termine avec succes.", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
