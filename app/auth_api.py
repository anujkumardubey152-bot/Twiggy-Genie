import os

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from google.auth.transport.requests import Request as GoogleRequest
from google.oauth2 import id_token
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


class GoogleLoginRequest(BaseModel):
    credential: str = Field(min_length=1)
    city: str = "Bengaluru"
    diet: str = "veg"
    allergens: list[str] = Field(default_factory=list)
    budget: int = Field(default=500, gt=0)
    address: str | None = None


@router.post("/api/auth/google")
def google_login(request: GoogleLoginRequest, db: Session = Depends(get_db)):
    client_id = os.getenv("GOOGLE_CLIENT_ID")
    if not client_id:
        raise HTTPException(500, "Google sign-in is not configured on the server.")
    try:
        identity = id_token.verify_oauth2_token(request.credential, GoogleRequest(), client_id)
    except ValueError:
        raise HTTPException(401, "Google sign-in token is invalid or expired.")
    email = str(identity.get("email", "")).strip().lower()
    if not email or identity.get("email_verified") is not True:
        raise HTTPException(401, "Google must provide a verified email address.")
    user = db.query(User).filter(User.email == email).first()
    if user is None:
        diet = request.diet.lower().strip()
        if diet not in {"veg", "jain", "eggetarian", "nonveg"}:
            raise HTTPException(422, "Unsupported food preference.")
        user = User(email=email, password_hash=None, city=request.city.strip() or "Bengaluru", diet=diet, allergens=request.allergens, default_budget=request.budget, address=request.address)
        db.add(user)
        db.commit()
        db.refresh(user)
    return {"token": create_user_token(user), "user": {"id": user.id, "email": user.email, "city": user.city, "diet": user.diet, "allergens": user.allergens, "default_budget": user.default_budget}}
