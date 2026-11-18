from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from core.database import get_db
from core import get_current_user
from models.user import User
from schemas.user import UserLogin, UserResponse, UserLoginResponse
from services.auth_service import authenticate_user

router = APIRouter()


@router.post("/login", response_model=UserLoginResponse)
def login(data: UserLogin, db: Session = Depends(get_db)):
    user, token = authenticate_user(db, data.email, data.password)
    return UserLoginResponse(
        access_token=token,
        token_type="bearer",
        user=UserResponse.model_validate(user)
    )


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return UserResponse.model_validate(current_user)
