import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routes.state import router
from app.simulation.engine import SimulationEngine


@asynccontextmanager
async def lifespan(app: FastAPI):
    seed = os.getenv("SIM_SEED")
    app.state.engine = SimulationEngine(seed=int(seed) if seed else None)
    app.state.engine.start()
    yield
    app.state.engine.stop()


app = FastAPI(title="GPU Scheduling Simulator", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)
