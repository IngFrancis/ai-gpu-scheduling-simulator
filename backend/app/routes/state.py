from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from app.simulation.engine import SimulationEngine

router = APIRouter()


class ControlRequest(BaseModel):
    paused: bool | None = None
    speed: float | None = None
    load: Literal["light", "normal", "heavy"] | None = None


class ResetRequest(BaseModel):
    seed: int | None = None


def _engine(request: Request) -> SimulationEngine:
    return request.app.state.engine


@router.get("/health")
def health():
    return {"status": "ok"}


@router.get("/state")
def get_state(request: Request):
    return _engine(request).get_state()


@router.post("/control")
def control(body: ControlRequest, request: Request):
    engine = _engine(request)
    try:
        engine.configure(paused=body.paused, speed=body.speed, load=body.load)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return engine.get_state()


@router.post("/step")
def step(request: Request):
    """Advance one tick (useful while paused to walk through a demo)."""
    engine = _engine(request)
    engine.step()
    return engine.get_state()


@router.post("/reset")
def reset(request: Request, body: ResetRequest | None = None):
    old = _engine(request)
    old.stop()
    engine = SimulationEngine(
        seed=body.seed if body else None,
        load=old.load,
        speed=old.speed,
    )
    engine.paused = old.paused
    request.app.state.engine = engine
    engine.start()
    return engine.get_state()
