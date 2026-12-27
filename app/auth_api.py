from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User
from app.schemas import (
    EvalTokenRequest,
    SignupRequest,
    LoginRequest
)
from app.core.security import (
    hash_password,
    verify_password,
    create_access_token
)
from app.core.auth import get_current_user

router = APIRouter()


def create_user_token(user: User):
    return create_access_token(user.id)


@router.post("/api/eval/token")
def evaluation_token(
    profile: EvalTokenRequest,
    db: Session = Depends(get_db)
):
    # Every evaluation request gets a fresh user.
    user = User(
        city=profile.city.strip(),
        diet=profile.diet,
        allergens=profile.allergens,
        default_budget=profile.budget,
        address=f"Evaluation delivery address, {profile.city}"
    )

    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_user_token(user)

    return {"token": token}


@router.post("/api/auth/signup")
def signup(
    request: SignupRequest,
    db: Session = Depends(get_db)
):
    email = request.email.strip().lower()

    existing = db.query(User).filter(
        User.email == email
    ).first()

    if existing:
        raise HTTPException(409, "Email already registered")

    user = User(
        email=email,
        password_hash=hash_password(request.password),
        city=request.city.strip(),
        diet=request.diet,
        allergens=request.allergens,
        default_budget=request.budget,
        address=request.address
    )

    db.add(user)
    db.commit()
    db.refresh(user)

    return {
        "token": create_user_token(user),
        "user": {
            "id": user.id,
            "email": user.email,
            "city": user.city,
            "diet": user.diet,
            "allergens": user.allergens,
            "default_budget": user.default_budget
        }
    }


@router.post("/api/auth/login")
def login(
    request: LoginRequest,
    db: Session = Depends(get_db)
):
    user = db.query(User).filter(
        User.email == request.email.strip().lower()
    ).first()

    if (
        user is None
        or user.password_hash is None
        or not verify_password(
            request.password,
            user.password_hash
        )
    ):
        raise HTTPException(401, "Invalid email or password")

    return {
        "token": create_user_token(user)
    }


@router.get("/api/auth/me")
def get_profile(user: User = Depends(get_current_user)):
    return {
        "id": user.id,
        "email": user.email,
        "city": user.city,
        "diet": user.diet,
        "allergens": user.allergens,
        "default_budget": user.default_budget,
        "address": user.address
    }
