# from fastapi import (APIRouter,Depends,HTTPException,Response,Cookie)
# from sqlalchemy.orm import Session 
# from core import get_db
# from schemas import SuperAdminLogin
# from services import authenticate_superadmin



# router = APIRouter()



# @router.post("/login")
# def login(data: SuperAdminLogin,response: Response,db: Session = Depends(get_db)):
#      sadmin,token = authenticate_superadmin(db,data.email,data.password)

#      return {
#         "access_token": token,
#         "token_type": "bearer",
#         "username": sadmin.name,
#         "role": "SuperAdmin"
#     }




from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from core.database import get_db
from core.dependencies import get_platform_admin
from models.user import User

from schemas.superadmin import (
    SuperAdminLogin,
    SuperAdminLoginResponse,
    SuperAdminMeResponse,
)

from services.superadmin_service import authenticate_superadmin


router = APIRouter()


@router.post(
    "/login",
    response_model=SuperAdminLoginResponse
)
def login(
    data: SuperAdminLogin,
    db: Session = Depends(get_db)
):
    user, token = authenticate_superadmin(
        db,
        data.email,
        data.password
    )

    if not user or not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    return SuperAdminLoginResponse(
        access_token=token,
        token_type="bearer",
        username=user.username,
        role="SuperAdmin"
    )
@router.get("/me", response_model=SuperAdminMeResponse)
def get_superadmin_profile(
    current_user: User = Depends(get_platform_admin)
):
    name = " ".join(
        part for part in [
            current_user.first_name,
            current_user.last_name
        ] if part
    ).strip()

    if not name:
        name = current_user.username

    return SuperAdminMeResponse(
        id=str(current_user.id),
        name=name,
        email=current_user.email,
        role="super_admin"
    )
