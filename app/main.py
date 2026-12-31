from contextlib import asynccontextmanager
from app.mcp_server import (
    mcp, mcp_app, cart_snapshot, cart_fingerprint, validate_order_cart
)
import math
from typing import Optional
from datetime import datetime, timezone

from fastapi import FastAPI, Depends, HTTPException, Query
from pydantic import BaseModel
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import func, inspect, text

from app.database import Base, engine, get_db
from app.models import Restaurant, Dish, User, Cart, OrderConfirmation
from app.core.auth import get_current_user

@asynccontextmanager
async def twiggy_lifespan(app):
    async with mcp.session_manager.run():
        yield

app = FastAPI(lifespan=twiggy_lifespan,

    title="Twiggy Genie Commerce API",
    description="Food commerce backend for Twiggy Genie",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Restrict to Vercel domain in production
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"]
)

Base.metadata.create_all(bind=engine)


def migrate_order_confirmation_approvals():
    """Add approval timestamps to existing SQLite/PostgreSQL deployments."""
    inspector = inspect(engine)
    if not inspector.has_table("order_confirmations"):
        return
    existing = {column["name"] for column in inspector.get_columns("order_confirmations")}
    timestamp_type = "TIMESTAMP WITH TIME ZONE" if engine.dialect.name == "postgresql" else "DATETIME"
    with engine.begin() as connection:
        if "standard_approved_at" not in existing:
            connection.execute(text(
                "ALTER TABLE order_confirmations ADD COLUMN standard_approved_at " + timestamp_type + " NULL"
            ))
        if "high_value_approved_at" not in existing:
            connection.execute(text(
                "ALTER TABLE order_confirmations ADD COLUMN high_value_approved_at " + timestamp_type + " NULL"
            ))


migrate_order_confirmation_approvals()


def distance_km(lat1, lon1, lat2, lon2):
    """Haversine distance between two geographic coordinates."""
    radius = 6371

    p1 = math.radians(lat1)
    p2 = math.radians(lat2)

    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)

    a = (
        math.sin(dp / 2) ** 2
        + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    )

    return 2 * radius * math.asin(math.sqrt(a))


def delivery_eta(prep_minutes, restaurant, user_lat, user_lng):
    if user_lat is None or user_lng is None:
        return None

    distance = distance_km(
        user_lat, user_lng,
        restaurant.lat, restaurant.lng
    )

    # Estimated average delivery speed: 25 km/hour
    travel_minutes = math.ceil(distance / 25 * 60)

    return {
        "distance_km": round(distance, 2),
        "travel_minutes": travel_minutes,
        "prep_minutes": prep_minutes,
        "total_minutes": prep_minutes + travel_minutes
    }


@app.get("/health")
def health():
    return {
        "status": "healthy",
        "service": "twiggy-commerce-api"
    }


class OrderApprovalRequest(BaseModel):
    approval_type: str


@app.post("/api/orders/{confirmation_id}/approve")
def approve_order_preview(
    confirmation_id: str,
    request: OrderApprovalRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):
    """Record a deliberate approval action from the authenticated web UI.

    Orders above ₹2,000 require two separate calls: standard, then high_value.
    """
    if request.approval_type not in {"standard", "high_value"}:
        raise HTTPException(400, "approval_type must be 'standard' or 'high_value'.")

    confirmation = db.query(OrderConfirmation).filter(
        OrderConfirmation.id == confirmation_id,
        OrderConfirmation.user_id == user.id
    ).with_for_update().first()
    if confirmation is None:
        raise HTTPException(404, "Order preview not found.")

    now = datetime.now(timezone.utc)
    expires = confirmation.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    if confirmation.used_at is not None:
        raise HTTPException(409, "This order preview has already been used.")
    if expires <= now:
        raise HTTPException(410, "Order preview expired. Please preview again.")

    cart = db.query(Cart).filter(
        Cart.id == confirmation.cart_id,
        Cart.user_id == user.id,
        Cart.status == "ACTIVE"
    ).with_for_update().first()
    if cart is None:
        raise HTTPException(409, "The cart is no longer active.")

    try:
        snapshot, _restaurant = validate_order_cart(db, user, cart)
    except Exception as exc:
        raise HTTPException(409, str(getattr(exc, "detail", exc)))

    if cart_fingerprint(snapshot) != confirmation.cart_fingerprint:
        raise HTTPException(409, "Cart changed after preview. Please preview again.")

    if request.approval_type == "standard":
        if confirmation.standard_approved_at is not None:
            raise HTTPException(409, "Standard approval was already recorded.")
        confirmation.standard_approved_at = now
    else:
        if snapshot["subtotal"] <= 2000:
            raise HTTPException(400, "High-value approval is only used for orders above ₹2,000.")
        if confirmation.standard_approved_at is None:
            raise HTTPException(409, "Standard approval must happen first.")
        if confirmation.high_value_approved_at is not None:
            raise HTTPException(409, "High-value approval was already recorded.")
        confirmation.high_value_approved_at = now

    db.commit()
    return {
        "success": True,
        "confirmation_id": confirmation.id,
        "approval_type": request.approval_type,
        "standard_approved": confirmation.standard_approved_at is not None,
        "high_value_approved": confirmation.high_value_approved_at is not None,
        "ready_to_place": (
            confirmation.standard_approved_at is not None
            and (snapshot["subtotal"] <= 2000 or confirmation.high_value_approved_at is not None)
        )
    }


@app.get("/api/restaurants/search")
def search_restaurants(
    city: str,
    cuisine: Optional[str] = None,
    diet: Optional[str] = None,
    max_price: Optional[int] = Query(None, ge=1),
    min_rating: Optional[float] = Query(None, ge=0, le=5),
    max_eta: Optional[int] = Query(None, ge=1),
    user_lat: Optional[float] = Query(None, ge=-90, le=90),
    user_lng: Optional[float] = Query(None, ge=-180, le=180),
    allergens: Optional[str] = None,
    open_only: bool = True,
    db: Session = Depends(get_db)
):
    if (user_lat is None) != (user_lng is None):
        raise HTTPException(
            status_code=400,
            detail="Both user_lat and user_lng must be provided."
        )

    allowed_diets = {"veg", "jain", "eggetarian", "nonveg"}

    if diet and diet not in allowed_diets:
        raise HTTPException(status_code=400, detail="Invalid diet.")

    blocked_allergens = {
        x.strip().lower()
        for x in (allergens or "").split(",")
        if x.strip()
    }

    query = db.query(Restaurant).filter(
        func.lower(Restaurant.city) == city.lower()
    )

    if cuisine:
        query = query.filter(
            func.lower(Restaurant.cuisine).contains(cuisine.lower())
        )

    if min_rating is not None:
        query = query.filter(Restaurant.rating >= min_rating)

    if open_only:
        query = query.filter(Restaurant.is_open.is_(True))

    restaurants = query.all()
    results = []

    for restaurant in restaurants:
        dishes_query = db.query(Dish).filter(
            Dish.restaurant_id == restaurant.id
        )

        if diet == "veg":
            dishes_query = dishes_query.filter(Dish.veg_type == "veg")

        elif diet == "jain":
            dishes_query = dishes_query.filter(
                Dish.veg_type == "veg",
                Dish.jain_friendly.is_(True)
            )

        elif diet == "eggetarian":
            dishes_query = dishes_query.filter(
                Dish.veg_type.in_(["veg", "egg"])
            )

        if max_price is not None:
            dishes_query = dishes_query.filter(
                Dish.price <= max_price
            )

        matching_dishes = dishes_query.order_by(
            Dish.prep_minutes.asc()
        ).all()

        if blocked_allergens:
            matching_dishes = [
                d for d in matching_dishes
                if not blocked_allergens.intersection(
                    {a.lower() for a in (d.allergens or [])}
                )
            ]

        if not matching_dishes:
            continue

        fastest_dish = matching_dishes[0]

        eta = delivery_eta(
            fastest_dish.prep_minutes,
            restaurant,
            user_lat,
            user_lng
        )

        if max_eta is not None:
            if eta is None or eta["total_minutes"] > max_eta:
                continue

        results.append({
            "restaurant_id": restaurant.id,
            "name": restaurant.name,
            "city": restaurant.city,
            "cuisine": restaurant.cuisine,
            "description": restaurant.description,
            "rating": restaurant.rating,
            "is_open": restaurant.is_open,
            "price_band": restaurant.price_band,
            "matching_dishes": len(matching_dishes),
            "recommended_dish": {
                "dish_id": fastest_dish.id,
                "name": fastest_dish.name,
                "price": fastest_dish.price,
                "spice_level": fastest_dish.spice_level,
                "prep_minutes": fastest_dish.prep_minutes
            },
            "delivery": eta
        })

    results.sort(key=lambda x: (-x["rating"], x["name"]))

    return {
        "count": len(results),
        "restaurants": results
    }


@app.get("/api/restaurants/{restaurant_id}/menu")
def get_menu(
    restaurant_id: str,
    db: Session = Depends(get_db)
):
    restaurant = db.query(Restaurant).filter(
        Restaurant.id == restaurant_id
    ).first()

    if not restaurant:
        raise HTTPException(
            status_code=404,
            detail="Restaurant not found."
        )

    dishes = db.query(Dish).filter(
        Dish.restaurant_id == restaurant_id
    ).order_by(Dish.price.asc()).all()

    return {
        "restaurant": {
            "id": restaurant.id,
            "name": restaurant.name,
            "city": restaurant.city,
            "cuisine": restaurant.cuisine,
            "rating": restaurant.rating,
            "is_open": restaurant.is_open,
            "open_hours": restaurant.open_hours
        },
        "dishes": [
            {
                "id": d.id,
                "name": d.name,
                "veg_type": d.veg_type,
                "jain_friendly": d.jain_friendly,
                "spice_level": d.spice_level,
                "allergens": d.allergens,
                "price": d.price,
                "prep_minutes": d.prep_minutes,
                "rating": d.rating
            }
            for d in dishes
        ]
    }

# Authentication and cart routers
from app.auth_api import router as auth_router
from app.commerce import router as commerce_router

app.include_router(auth_router)
app.include_router(commerce_router)


from app.simulator import router as simulator_router
from app.genie_api import router as genie_router
app.include_router(simulator_router)
app.include_router(genie_router)


# MCP catch-all mount must remain last.
app.mount("/", mcp_app)



