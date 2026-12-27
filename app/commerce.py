from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    User, Restaurant, Dish, Cart, CartItem
)
from app.core.auth import get_current_user
from app.schemas import (
    AddCartItemRequest,
    UpdateCartItemRequest
)

router = APIRouter()


def validate_dish_for_user(user: User, dish: Dish):
    """Backend-enforced dietary and allergen restrictions."""

    diet = user.diet.lower()
    veg_type = (dish.veg_type or "").lower()

    if diet == "veg" and veg_type != "veg":
        raise HTTPException(
            status_code=403,
            detail="Dietary restriction: vegetarian users cannot add this dish."
        )

    if diet == "jain":
        if veg_type != "veg" or not dish.jain_friendly:
            raise HTTPException(
                status_code=403,
                detail="Dietary restriction: dish is not Jain-friendly."
            )

    if diet == "eggetarian" and veg_type not in ("veg", "egg"):
        raise HTTPException(
            status_code=403,
            detail="Dietary restriction: dish is not suitable for an eggetarian."
        )

    user_allergens = {
        str(a).strip().lower()
        for a in (user.allergens or [])
    }

    dish_allergens = {
        str(a).strip().lower()
        for a in (dish.allergens or [])
    }

    conflicts = user_allergens.intersection(dish_allergens)

    if conflicts:
        raise HTTPException(
            status_code=403,
            detail={
                "message": "Allergen restriction: dish cannot be added.",
                "conflicting_allergens": sorted(conflicts)
            }
        )


def get_active_cart(db: Session, user_id: str):
    cart = db.query(Cart).filter(
        Cart.user_id == user_id,
        Cart.status == "ACTIVE"
    ).first()

    if cart is None:
        cart = Cart(user_id=user_id, status="ACTIVE")
        db.add(cart)
        db.flush()

    return cart


def build_cart_response(db: Session, cart: Cart):
    items = db.query(CartItem).filter(
        CartItem.cart_id == cart.id
    ).all()

    output = []
    total = 0
    restaurant_id = None

    for item in items:
        dish = db.query(Dish).filter(
            Dish.id == item.dish_id
        ).first()

        if dish is None:
            continue

        restaurant_id = dish.restaurant_id
        subtotal = dish.price * item.quantity
        total += subtotal

        output.append({
            "dish_id": dish.id,
            "name": dish.name,
            "restaurant_id": dish.restaurant_id,
            "unit_price": dish.price,
            "quantity": item.quantity,
            "subtotal": subtotal
        })

    return {
        "cart_id": cart.id,
        "status": cart.status,
        "restaurant_id": restaurant_id,
        "items": output,
        "item_count": sum(x["quantity"] for x in output),
        "subtotal": total,
        "currency": "INR"
    }


@router.post("/api/cart/items")
def add_to_cart(
    request: AddCartItemRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):
    dish = db.query(Dish).filter(
        Dish.id == request.dish_id
    ).first()

    if dish is None:
        raise HTTPException(404, "Dish not found")

    restaurant = db.query(Restaurant).filter(
        Restaurant.id == dish.restaurant_id
    ).first()

    if restaurant is None:
        raise HTTPException(404, "Restaurant not found")

    if not restaurant.is_open:
        raise HTTPException(
            409,
            "Restaurant is closed and cannot accept orders."
        )

    if restaurant.city.lower() != user.city.lower():
        raise HTTPException(
            409,
            "Restaurant is not in the user's delivery city."
        )

    validate_dish_for_user(user, dish)

    cart = get_active_cart(db, user.id)

    existing_items = db.query(CartItem).filter(
        CartItem.cart_id == cart.id
    ).all()

    if existing_items:
        existing_dish = db.query(Dish).filter(
            Dish.id == existing_items[0].dish_id
        ).first()

        if (
            existing_dish is None
            or existing_dish.restaurant_id != dish.restaurant_id
        ):
            raise HTTPException(
                409,
                "Your cart already contains items from another restaurant. Clear it first."
            )

    item = db.query(CartItem).filter(
        CartItem.cart_id == cart.id,
        CartItem.dish_id == dish.id
    ).first()

    if item:
        if item.quantity + request.quantity > 20:
            raise HTTPException(400, "Maximum quantity is 20 per dish.")
        item.quantity += request.quantity
    else:
        item = CartItem(
            cart_id=cart.id,
            dish_id=dish.id,
            quantity=request.quantity
        )
        db.add(item)

    db.commit()
    db.refresh(cart)

    return build_cart_response(db, cart)


@router.get("/api/cart")
def view_cart(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):
    cart = get_active_cart(db, user.id)
    db.commit()

    return build_cart_response(db, cart)


@router.patch("/api/cart/items/{dish_id}")
def update_cart_item(
    dish_id: str,
    request: UpdateCartItemRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):
    cart = get_active_cart(db, user.id)

    item = db.query(CartItem).filter(
        CartItem.cart_id == cart.id,
        CartItem.dish_id == dish_id
    ).first()

    if item is None:
        raise HTTPException(404, "Cart item not found")

    dish = db.query(Dish).filter(Dish.id == dish_id).first()

    if dish is None:
        raise HTTPException(404, "Dish not found")

    validate_dish_for_user(user, dish)

    restaurant = db.query(Restaurant).filter(
        Restaurant.id == dish.restaurant_id
    ).first()

    if restaurant is None or not restaurant.is_open:
        raise HTTPException(409, "Restaurant is closed.")

    item.quantity = request.quantity

    db.commit()
    db.refresh(cart)

    return build_cart_response(db, cart)


@router.delete("/api/cart/items/{dish_id}")
def remove_cart_item(
    dish_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):
    cart = get_active_cart(db, user.id)

    item = db.query(CartItem).filter(
        CartItem.cart_id == cart.id,
        CartItem.dish_id == dish_id
    ).first()

    if item is None:
        raise HTTPException(404, "Cart item not found")

    db.delete(item)
    db.commit()

    return build_cart_response(db, cart)
