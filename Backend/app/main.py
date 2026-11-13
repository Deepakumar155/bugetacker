from fastapi import FastAPI

from api.v1.router import api_router


app = FastAPI(
    title="Bug Tracker API",
    version="1.0.0"
)

app.include_router(
    api_router,
    prefix="/api/v1"
)


@app.get("/")
def root():

    return {
        "message": "Bug Tracker API is running"
    }