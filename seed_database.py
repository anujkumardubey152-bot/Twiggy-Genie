import json
from datetime import datetime
from pathlib import Path

from sqlalchemy import inspect
from app.database import Base, engine, SessionLocal
from app.models import Restaurant, Dish

DATA_FILE = Path(__file__).parent / "database_export.json"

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

            db.merge(model(**clean))

        db.commit()
        print(f"{table_name}: imported {len(rows)} records")

    print("Database seeding completed.")

except Exception:
    db.rollback()
    raise

finally:
    db.close()
