from pydantic import BaseModel, Field, ConfigDict, field_validator
from typing import Optional


ALLOWED_DIETS = {"veg", "jain", "eggetarian", "nonveg"}


class EvalTokenRequest(BaseModel):
    diet: str
    allergens: list[str] = Field(default_factory=list)
    city: str = Field(min_length=1)
    budget: int = Field(default=500, gt=0)

    @field_validator("diet")
    @classmethod
    def validate_diet(cls, value):
        value = value.lower().strip()
        if value not in ALLOWED_DIETS:
            raise ValueError("Unsupported diet")
        return value


class SignupRequest(BaseModel):
    email: str
    password: str = Field(min_length=8)
    city: str
    diet: str
    allergens: list[str] = Field(default_factory=list)
    budget: int = Field(default=500, gt=0)
    address: Optional[str] = None

    @field_validator("diet")
    @classmethod
    def validate_diet(cls, value):
        value = value.lower().strip()
        if value not in ALLOWED_DIETS:
            raise ValueError("Unsupported diet")
        return value


class LoginRequest(BaseModel):
    email: str
    password: str


class AddCartItemRequest(BaseModel):
    dish_id: str
    quantity: int = Field(default=1, ge=1, le=20)


class UpdateCartItemRequest(BaseModel):
    quantity: int = Field(ge=1, le=20)
