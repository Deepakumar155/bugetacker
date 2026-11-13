from fastapi import (APIRouter,Depends,HTTPException,Response,Cookie)
from sqlalchemy.orm import Session 
from core import get_db
from schemas import SuperAdminLogin
from services import authenticate_superadmin



router = APIRouter()



@router.post("/login")
def login(data: SuperAdminLogin,response: Response,db: Session = Depends(get_db)):
     sadmin,token = authenticate_superadmin(db,data.email,data.password)

     return {
        "access_token": token,
        "token_type": "bearer",
        "username": sadmin.name,
        "role": "SuperAdmin"
    }