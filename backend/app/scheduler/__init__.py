from app.scheduler.fifo import fifo_schedule
from app.scheduler.smart import smart_schedule

POLICIES = {
    "fifo": {
        "label": "FIFO",
        "summary": "One job per GPU, strict arrival order",
        "schedule": fifo_schedule,
    },
    "smart": {
        "label": "Optimized",
        "summary": "Best-fit packing, big jobs first, aging + backfill",
        "schedule": smart_schedule,
    },
}
