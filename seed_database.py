
import json
from datetime import datetime
from pathlib import Path

from sqlalchemy import inspect
from app.database import Base, engine, SessionLocal
from app.models import Restaurant, Dish

DATA_FILE = Path(__file__).parent / "database_export.json"

CITY_COORDS = {
    "bengaluru": (12.9716, 77.5946),
    "bangalore": (12.9716, 77.5946),
    "chennai": (13.0827, 80.2707),
    "delhi": (28.6139, 77.2090),
    "hyderabad": (17.3850, 78.4867),
    "mumbai": (19.0760, 72.8777),
    "pune": (18.5204, 73.8567),
}

if not DATA_FILE.exists():
    raise FileNotFoundError(f"Missing dataset: {DATA_FILE}")

data = json.loads(DATA_FILE.read_text(encoding="utf-8"))

Base.metadata.create_all(bind=engine)
db = SessionLocal()


def restore_value(column, value):
    if value is None:
        return None

    if isinstance(column.type, type(__import__("sqlalchemy").DateTime())):
        if isinstance(value, str):
            return datetime.fromisoformat(value.replace("Z", "+00:00"))

    return value


try:
    for model in [Restaurant, Dish]:
        table_name = model.__tablename__
        rows = data.get(table_name, [])
        mapper = inspect(model)

        for row in rows:
            clean = {}

            for column in mapper.columns:
                name = column.name
                if name in row:
                    clean[name] = restore_value(column, row[name])

            if model is Restaurant:
                city = str(clean.get("city", "")).strip().lower()

                if city not in CITY_COORDS:
                    raise ValueError(
                        f"Unknown restaurant city '{city}'. "
                        "Add its coordinates to CITY_COORDS."
                    )

                default_lat, default_lng = CITY_COORDS[city]

                if clean.get("lat") is None:
                    clean["lat"] = default_lat

                if clean.get("lng") is None:
                    clean["lng"] = default_lng

            db.merge(model(**clean))

        db.commit()
        print(f"{table_name}: imported {len(rows)} records")

    print("Database seeding completed successfully.")

except Exception:
    db.rollback()
    raise

finally:
    db.close()
