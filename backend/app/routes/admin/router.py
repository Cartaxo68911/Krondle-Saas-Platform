from fastapi import APIRouter, Depends

from .deps import require_user
from .staff import router as staff_router
from .services import router as services_router
from .working_hours import router as working_hours_router
from .exceptions import router as exceptions_router
from .calendar import router as calendar_router
from .appointments import router as appointments_router
from .staff_services import router as staff_services_router
from ..admin_finance_movements import router as finance_movements_router

router = APIRouter(
    prefix="/api/admin",
    tags=["admin"],
    dependencies=[Depends(require_user)],
)

router.include_router(staff_router)
router.include_router(services_router)
router.include_router(working_hours_router)
router.include_router(exceptions_router)
router.include_router(calendar_router)
router.include_router(appointments_router)
router.include_router(staff_services_router)
router.include_router(finance_movements_router)