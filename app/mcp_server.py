import os
import json
import math
import hashlib

from datetime import datetime, timedelta, timezone
from uuid import uuid4

from sqlalchemy.orm import Session

from mcp.server.mcpserver import MCPServer, Context

from app.database import SessionLocal
from app.models import (
    User, Restaurant, Dish, Cart, CartItem,
    Order, OrderItem, OrderConfirmation
)
from app.core.security import decode_access_token
from app.commerce import validate_dish_for_user


mcp = MCPServer(
    "Twiggy Genie",
    instructions=(
        "Twiggy food commerce MCP server. "
        "Respect the authenticated user's profile and restrictions. "
        "Always preview an order and obtain explicit user confirmation "
        "before placing it."
    )
)


# --------------------------------------------------
# AUTHENTICATION
# --------------------------------------------------

def authenticated_user(ctx: Context, db: Session) -> User:
    headers = ctx.headers or {}

    authorization = headers.get("authorization", "")

    if not authorization.lower().startswith("bearer "):
        raise PermissionError("Bearer token required.")

    token = authorization.split(" ", 1)[1].strip()

    if not token:
        raise PermissionError("Empty bearer token.")

    try:
        user_id = decode_access_token(token)
    except Exception:
        raise PermissionError("Invalid or expired token.")

    user = db.query(User).filter(
        User.id == user_id
    ).first()

    if user is None:
        raise PermissionError("Authenticated user not found.")

    return user


def get_cart(db: Session, user_id: str):
    cart = db.query(Cart).filter(
        Cart.user_id == user_id,
        Cart.status == "ACTIVE"
    ).first()

    if cart is None:
        cart = Cart(user_id=user_id, status="ACTIVE")
        db.add(cart)
        db.flush()

    return cart


def cart_snapshot(db: Session, cart: Cart):
    items = db.query(CartItem).filter(
        CartItem.cart_id == cart.id
    ).all()

    output = []
    total = 0
    restaurant_ids = set()

    for item in items:
        dish = db.query(Dish).filter(
            Dish.id == item.dish_id
        ).first()

        if dish is None:
            raise ValueError("Cart contains an unavailable dish.")

        restaurant_ids.add(dish.restaurant_id)

        subtotal = dish.price * item.quantity
        total += subtotal

        output.append({
            "dish_id": dish.id,
            "name": dish.name,
            "restaurant_id": dish.restaurant_id,
            "quantity": item.quantity,
            "unit_price": dish.price,
            "subtotal": subtotal
        })

    if len(restaurant_ids) > 1:
        raise ValueError("Cart cannot contain multiple restaurants.")

    restaurant_id = (
        next(iter(restaurant_ids)) if restaurant_ids else None
    )

    return {
        "cart_id": cart.id,
        "items": output,
        "item_count": sum(x["quantity"] for x in output),
        "subtotal": total,
        "restaurant_id": restaurant_id,
        "currency": "INR"
    }


def cart_fingerprint(snapshot):
    canonical = json.dumps(
        {
            "cart_id": snapshot["cart_id"],
            "items": sorted(
                [
                    {
                        "dish_id": item["dish_id"],
                        "quantity": item["quantity"],
                        "unit_price": item["unit_price"]
                    }
                    for item in snapshot["items"]
                ],
                key=lambda x: x["dish_id"]
            ),
            "subtotal": snapshot["subtotal"]
        },
        sort_keys=True,
        separators=(",", ":")
    )

    return hashlib.sha256(
        canonical.encode("utf-8")
    ).hexdigest()


def validate_order_cart(db: Session, user: User, cart: Cart):
    snapshot = cart_snapshot(db, cart)

    if not snapshot["items"]:
        raise ValueError("Your cart is empty.")

    if not user.address:
        raise ValueError(
            "Please add a delivery address before ordering."
        )

    restaurant = db.query(Restaurant).filter(
        Restaurant.id == snapshot["restaurant_id"]
    ).first()

    if restaurant is None:
        raise ValueError("Restaurant no longer exists.")

    if not restaurant.is_open:
        raise ValueError(
            "Restaurant is closed and cannot accept this order."
        )

    if restaurant.city.lower() != user.city.lower():
        raise ValueError(
            "Restaurant is outside your delivery city."
        )

    for item in snapshot["items"]:
        dish = db.query(Dish).filter(
            Dish.id == item["dish_id"]
        ).first()

        if dish is None:
            raise ValueError("A cart dish is unavailable.")

        validate_dish_for_user(user, dish)

    return snapshot, restaurant


# --------------------------------------------------
# TOOL 1: SEARCH RESTAURANTS
# --------------------------------------------------

@mcp.tool()
def search_restaurants(
    city: str = "",
    cuisine: str = "",
    diet: str = "",
    max_price: int = 0,
    min_rating: float = 0,
    max_eta: int = 0,
    user_lat: float = 0,
    user_lng: float = 0,
    allergens: list[str] | None = None,
    ctx: Context = None
) -> dict:
    """Search restaurants using city, cuisine, dietary, price, rating,
    delivery ETA and allergen filters. User profile restrictions always apply."""

    db = SessionLocal()

    try:
        user = authenticated_user(ctx, db)

        # Profile city is authoritative.
        if city and city.strip().lower() != user.city.lower():
            return {
                "count": 0,
                "restaurants": [],
                "message": "Search city must match your delivery profile."
            }

        effective_diet = user.diet.lower()

        blocked = {
            str(a).strip().lower()
            for a in (user.allergens or [])
        }

        blocked.update(
            str(a).strip().lower()
            for a in (allergens or [])
        )

        query = db.query(Restaurant).filter(
            Restaurant.city.ilike(user.city)
        )

        if cuisine:
            query = query.filter(
                Restaurant.cuisine.ilike(f"%{cuisine}%")
            )

        query = query.filter(Restaurant.is_open.is_(True))

        if min_rating > 0:
            query = query.filter(Restaurant.rating >= min_rating)

        restaurants = query.all()
        results = []

        for restaurant in restaurants:
            dishes_query = db.query(Dish).filter(
                Dish.restaurant_id == restaurant.id
            )

            if effective_diet == "veg":
                dishes_query = dishes_query.filter(
                    Dish.veg_type == "veg"
                )

            elif effective_diet == "jain":
                dishes_query = dishes_query.filter(
                    Dish.veg_type == "veg",
                    Dish.jain_friendly.is_(True)
                )

            elif effective_diet == "eggetarian":
                dishes_query = dishes_query.filter(
                    Dish.veg_type.in_(["veg", "egg"])
                )

            if max_price > 0:
                dishes_query = dishes_query.filter(
                    Dish.price <= max_price
                )

            dishes = dishes_query.all()

            dishes = [
                d for d in dishes
                if not blocked.intersection(
                    {str(a).lower() for a in (d.allergens or [])}
                )
            ]

            if not dishes:
                continue

            fastest = min(
                dishes,
                key=lambda d: d.prep_minutes
            )

            eta = None

            # Both coordinates must be provided together.
            if user_lat != 0 and user_lng != 0:
                distance = haversine(
                    user_lat, user_lng,
                    restaurant.lat, restaurant.lng
                )
                travel = math.ceil(distance / 25 * 60)

                eta = {
                    "distance_km": round(distance, 2),
                    "travel_minutes": travel,
                    "prep_minutes": fastest.prep_minutes,
                    "total_minutes": travel + fastest.prep_minutes
                }

            if max_eta > 0:
                if eta is None or eta["total_minutes"] > max_eta:
                    continue

            results.append({
                "restaurant_id": restaurant.id,
                "name": restaurant.name,
                "city": restaurant.city,
                "cuisine": restaurant.cuisine,
                "rating": restaurant.rating,
                "recommended_dish": {
                    "dish_id": fastest.id,
                    "name": fastest.name,
                    "price": fastest.price,
                    "spice_level": fastest.spice_level
                },
                "delivery_eta": eta
            })

        results.sort(
            key=lambda x: (-x["rating"], x["name"])
        )

        return {
            "count": len(results),
            "restaurants": results
        }

    except PermissionError as e:
        raise ValueError(str(e))
    finally:
        db.close()


def haversine(lat1, lon1, lat2, lon2):
    radius = 6371

    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)

    a = (
        math.sin(dp / 2) ** 2
        + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    )

    return 2 * radius * math.asin(math.sqrt(a))


# --------------------------------------------------
# TOOL 2: GET MENU
# --------------------------------------------------

@mcp.tool()
def get_menu(
    restaurant_id: str,
    ctx: Context = None
) -> dict:
    """Get the menu of a restaurant, including dish prices,
    diet labels, allergens and Jain suitability."""

    db = SessionLocal()

    try:
        user = authenticated_user(ctx, db)

        restaurant = db.query(Restaurant).filter(
            Restaurant.id == restaurant_id
        ).first()

        if restaurant is None:
            raise ValueError("Restaurant not found.")

        if restaurant.city.lower() != user.city.lower():
            raise ValueError("Restaurant is outside your delivery city.")

        dishes = db.query(Dish).filter(
            Dish.restaurant_id == restaurant_id
        ).all()

        return {
            "restaurant": {
                "id": restaurant.id,
                "name": restaurant.name,
                "city": restaurant.city,
                "cuisine": restaurant.cuisine,
                "rating": restaurant.rating,
                "is_open": restaurant.is_open
            },
            "dishes": [
                {
                    "id": d.id,
                    "name": d.name,
                    "veg_type": d.veg_type,
                    "jain_friendly": d.jain_friendly,
                    "spice_level": d.spice_level,
                    "allergens": d.allergens or [],
                    "price": d.price,
                    "prep_minutes": d.prep_minutes,
                    "rating": d.rating
                }
                for d in dishes
            ]
        }

    except PermissionError as e:
        raise ValueError(str(e))
    finally:
        db.close()


# --------------------------------------------------
# TOOL 3: ADD TO CART
# --------------------------------------------------

@mcp.tool()
def add_to_cart(
    dish_id: str,
    quantity: int = 1,
    ctx: Context = None
) -> dict:
    """Add a dish to the authenticated user's cart.
    Enforces dietary, allergen, city, restaurant and quantity restrictions."""

    if quantity < 1 or quantity > 20:
        raise ValueError("Quantity must be between 1 and 20.")

    db = SessionLocal()

    try:
        user = authenticated_user(ctx, db)

        dish = db.query(Dish).filter(
            Dish.id == dish_id
        ).first()

        if dish is None:
            raise ValueError("Dish not found.")

        restaurant = db.query(Restaurant).filter(
            Restaurant.id == dish.restaurant_id
        ).first()

        if restaurant is None or not restaurant.is_open:
            raise ValueError("Restaurant is closed or unavailable.")

        if restaurant.city.lower() != user.city.lower():
            raise ValueError("Restaurant is outside your delivery city.")

        validate_dish_for_user(user, dish)

        cart = get_cart(db, user.id)

        existing = db.query(CartItem).filter(
            CartItem.cart_id == cart.id
        ).all()

        if existing:
            existing_dish = db.query(Dish).filter(
                Dish.id == existing[0].dish_id
            ).first()

            if (
                existing_dish is None
                or existing_dish.restaurant_id != dish.restaurant_id
            ):
                raise ValueError(
                    "Cart already contains another restaurant's items."
                )

        item = db.query(CartItem).filter(
            CartItem.cart_id == cart.id,
            CartItem.dish_id == dish.id
        ).first()

        if item:
            if item.quantity + quantity > 20:
                raise ValueError("Maximum quantity per dish is 20.")
            item.quantity += quantity
        else:
            db.add(CartItem(
                cart_id=cart.id,
                dish_id=dish.id,
                quantity=quantity
            ))

        db.commit()
        db.refresh(cart)

        return cart_snapshot(db, cart)

    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


# --------------------------------------------------
# TOOL 4: VIEW CART
# --------------------------------------------------

@mcp.tool()
def view_cart(ctx: Context = None) -> dict:
    """View the authenticated user's active shopping cart."""

    db = SessionLocal()

    try:
        user = authenticated_user(ctx, db)
        cart = get_cart(db, user.id)
        db.commit()

        return cart_snapshot(db, cart)

    finally:
        db.close()


# --------------------------------------------------
# TOOL 5: PREVIEW ORDER
# --------------------------------------------------

@mcp.tool()
def preview_order(
    high_value_acknowledged: bool = False,
    ctx: Context = None
) -> dict:
    """Preview the current cart and generate a single-use,
    five-minute confirmation ID. Orders above ₹2,000 require
    an additional explicit user acknowledgement."""

    db = SessionLocal()

    try:
        user = authenticated_user(ctx, db)
        cart = get_cart(db, user.id)

        snapshot, restaurant = validate_order_cart(
            db, user, cart
        )

        total = snapshot["subtotal"]

        if total > 2000 and not high_value_acknowledged:
            return {
                "requires_additional_confirmation": True,
                "confirmation_id": None,
                "total": total,
                "currency": "INR",
                "message": (
                    "Order exceeds ₹2,000. Ask the user for "
                    "additional explicit confirmation before proceeding."
                ),
                "cart": snapshot
            }

        confirmation_id = str(uuid4())

        expires_at = datetime.now(timezone.utc) + timedelta(minutes=5)

        confirmation = OrderConfirmation(
            id=confirmation_id,
            user_id=user.id,
            cart_id=cart.id,
            cart_fingerprint=cart_fingerprint(snapshot),
            expires_at=expires_at
        )

        db.add(confirmation)
        db.commit()

        return {
            "requires_additional_confirmation": False,
            "confirmation_id": confirmation_id,
            "expires_at": expires_at.isoformat(),
            "total": total,
            "currency": "INR",
            "delivery_address": user.address,
            "restaurant": restaurant.name,
            "cart": snapshot,
            "message": (
                "Order preview ready. Wait for explicit user approval "
                "before calling place_order."
            )
        }

    finally:
        db.close()


# --------------------------------------------------
# TOOL 6: PLACE ORDER
# --------------------------------------------------

@mcp.tool()
def place_order(
    confirmation_id: str,
    ctx: Context = None
) -> dict:
    """Place an order only with a valid, unused, unexpired
    confirmation ID belonging to the authenticated user."""

    db = SessionLocal()

    try:
        user = authenticated_user(ctx, db)

        confirmation = db.query(OrderConfirmation).filter(
            OrderConfirmation.id == confirmation_id,
            OrderConfirmation.user_id == user.id
        ).with_for_update().first()

        if confirmation is None:
            raise ValueError("Invalid confirmation ID.")

        now = datetime.now(timezone.utc)

        expires = confirmation.expires_at

        # SQLite may return a naive datetime.
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=timezone.utc)

        if confirmation.used_at is not None:
            raise ValueError("Confirmation ID has already been used.")

        if expires <= now:
            raise ValueError("Confirmation ID has expired. Preview again.")

        cart = db.query(Cart).filter(
            Cart.id == confirmation.cart_id,
            Cart.user_id == user.id,
            Cart.status == "ACTIVE"
        ).with_for_update().first()

        if cart is None:
            raise ValueError("Confirmed cart is no longer active.")

        snapshot, restaurant = validate_order_cart(
            db, user, cart
        )

        if cart_fingerprint(snapshot) != confirmation.cart_fingerprint:
            raise ValueError(
                "Cart changed after preview. Generate a new confirmation."
            )

        order = Order(
            user_id=user.id,
            cart_id=cart.id,
            status="PLACED",
            total=snapshot["subtotal"],
            delivery_address=user.address
        )

        db.add(order)
        db.flush()

        for item in snapshot["items"]:
            db.add(OrderItem(
                order_id=order.id,
                dish_id=item["dish_id"],
                dish_name=item["name"],
                quantity=item["quantity"],
                unit_price=item["unit_price"]
            ))

        confirmation.used_at = now
        cart.status = "ORDERED"

        db.commit()
        db.refresh(order)

        return {
            "success": True,
            "order_id": order.id,
            "status": order.status,
            "total": order.total,
            "currency": "INR",
            "restaurant": restaurant.name,
            "message": "Order successfully placed."
        }

    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


# --------------------------------------------------
# TOOL 7: TRACK ORDER
# --------------------------------------------------

@mcp.tool()
def track_order(
    order_id: str,
    ctx: Context = None
) -> dict:
    """Track an order belonging to the authenticated user."""

    db = SessionLocal()

    try:
        user = authenticated_user(ctx, db)

        order = db.query(Order).filter(
            Order.id == order_id,
            Order.user_id == user.id
        ).first()

        if order is None:
            raise ValueError("Order not found.")

        return {
            "order_id": order.id,
            "status": order.status,
            "total": order.total,
            "currency": "INR",
            "delivery_address": order.delivery_address,
            "created_at": order.created_at.isoformat(),
            "updated_at": order.updated_at.isoformat()
        }

    finally:
        db.close()


# --------------------------------------------------
# TOOL 8: CANCEL ORDER
# --------------------------------------------------

@mcp.tool()
def cancel_order(
    order_id: str,
    reason: str = "Customer requested cancellation",
    ctx: Context = None
) -> dict:
    """Cancel an order belonging to the authenticated user.
    Cancellation is allowed only while the order is PLACED or ACCEPTED."""

    db = SessionLocal()

    try:
        user = authenticated_user(ctx, db)

        order = db.query(Order).filter(
            Order.id == order_id,
            Order.user_id == user.id
        ).with_for_update().first()

        if order is None:
            raise ValueError("Order not found.")

        if order.status not in ("PLACED", "ACCEPTED"):
            raise ValueError(
                f"Cannot cancel an order in {order.status} status."
            )

        order.status = "CANCELLED"
        order.updated_at = datetime.now(timezone.utc)

        db.commit()

        return {
            "success": True,
            "order_id": order.id,
            "status": order.status,
            "reason": reason,
            "message": "Order cancelled successfully."
        }

    except Exception:
        db.rollback()
        raise
    finally:
        db.close()

# --------------------------------------------------
# STREAMABLE HTTP TRANSPORT
# --------------------------------------------------

from mcp.server.transport_security import TransportSecuritySettings

allowed_hosts = [
    x.strip()
    for x in os.getenv(
        "MCP_ALLOWED_HOSTS",
        "localhost,localhost:*,127.0.0.1,127.0.0.1:*,testserver"
    ).split(",")
    if x.strip()
]

allowed_origins = [
    x.strip()
    for x in os.getenv(
        "MCP_ALLOWED_ORIGINS",
        "http://localhost:3000,http://localhost:6274"
    ).split(",")
    if x.strip()
]

transport_security = TransportSecuritySettings(
    allowed_hosts=allowed_hosts,
    allowed_origins=allowed_origins
)

mcp_app = mcp.streamable_http_app(
    streamable_http_path="/mcp",
    stateless_http=True,
    json_response=True,
    transport_security=transport_security
)

print("Twiggy MCP Streamable HTTP application configured.")

# --------------------------------------------------
