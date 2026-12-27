import os
import secrets

from datetime import datetime, timezone

from fastapi import APIRouter, Header, HTTPException, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Order

router = APIRouter(prefix="/api/simulator", tags=["Simulator"])

ORDER_STATES = [
    "PLACED",
    "ACCEPTED",
    "PREPARING",
    "OUT_FOR_DELIVERY",
    "DELIVERED"
]


@router.post("/orders/{order_id}/advance")
def advance_order(
    order_id: str,
    x_simulator_key: str = Header(default=""),
    db: Session = Depends(get_db)
):
    expected_key = os.getenv("SIMULATOR_API_KEY")

    if not expected_key or not secrets.compare_digest(
        x_simulator_key, expected_key
    ):
        raise HTTPException(401, "Invalid simulator credentials.")

    order = db.query(Order).filter(
        Order.id == order_id
    ).with_for_update().first()

    if order is None:
        raise HTTPException(404, "Order not found.")

    if order.status == "CANCELLED":
        raise HTTPException(409, "Cancelled order cannot advance.")

    if order.status not in ORDER_STATES:
        raise HTTPException(409, "Invalid order state.")

    current_index = ORDER_STATES.index(order.status)

    if current_index == len(ORDER_STATES) - 1:
        return {
            "order_id": order.id,
            "status": order.status,
            "message": "Order already delivered."
        }

    order.status = ORDER_STATES[current_index + 1]
    order.updated_at = datetime.now(timezone.utc)

    db.commit()

    return {
        "order_id": order.id,
        "previous_status": ORDER_STATES[current_index],
        "status": order.status,
        "message": "Order lifecycle advanced."
    }


@router.post("/orders/advance-next")
def advance_next_order(
    x_simulator_key: str = Header(default=""),
    db: Session = Depends(get_db)
):
    expected_key = os.getenv("SIMULATOR_API_KEY")

    if not expected_key or not secrets.compare_digest(
        x_simulator_key, expected_key
    ):
        raise HTTPException(401, "Invalid simulator credentials.")

    order = db.query(Order).filter(
        Order.status.in_(ORDER_STATES[:-1])
    ).order_by(Order.created_at.asc()).with_for_update().first()

    if order is None:
        return {"message": "No active orders to advance."}

    previous = order.status
    order.status = ORDER_STATES[ORDER_STATES.index(previous) + 1]
    order.updated_at = datetime.now(timezone.utc)

    db.commit()

    return {
        "order_id": order.id,
        "previous_status": previous,
        "status": order.status
    }
