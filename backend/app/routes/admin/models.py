# app/routes/admin/models.py
from __future__ import annotations

from typing import Any, List, Optional, Literal

from pydantic import BaseModel, Field


# ==========================================================
# STAFF
# ==========================================================

class StaffCreateIn(BaseModel):
    name: str
    color_hex: Optional[str] = None
    active: bool = True
    email: str = Field(..., min_length=1)
    phone_e164: str = Field(..., min_length=1)
    title: str = Field(..., min_length=1)
    notes: Optional[str] = None


class StaffCreateDB(StaffCreateIn):
    business_id: str


class StaffUpdate(BaseModel):
    name: Optional[str] = None
    color_hex: Optional[str] = None
    active: Optional[bool] = None
    email: Optional[str] = None
    phone_e164: Optional[str] = None
    title: Optional[str] = None
    notes: Optional[str] = None
    avatar_pos_x: Optional[int] = None
    avatar_pos_y: Optional[int] = None


# ==========================================================
# SERVICES
# ==========================================================

class ServiceCreate(BaseModel):
    name: str
    price_cents: Optional[int] = None
    price_eur: Optional[Any] = None
    duration_min: int = Field(..., gt=0)
    buffer_min: int = Field(0, ge=0)
    active: bool = True
    avatar_pos_x: Optional[int] = 50
    avatar_pos_y: Optional[int] = 50


class ServiceCreateDB(ServiceCreate):
    business_id: str


class ServiceUpdate(BaseModel):
    name: Optional[str] = None
    price_cents: Optional[int] = None
    price_eur: Optional[Any] = None
    duration_min: Optional[int] = None
    buffer_min: Optional[int] = None
    active: Optional[bool] = None


# ==========================================================
# WORKING HOURS
# ==========================================================

class WorkingHoursRowIn(BaseModel):
    weekday: int = Field(..., ge=0, le=6)
    start_time: str
    end_time: str


class WorkingHoursBulkSet(BaseModel):
    staff_id: str
    rows: List[WorkingHoursRowIn]


class WorkingHoursRowDB(WorkingHoursRowIn):
    business_id: str
    staff_id: str


class BusinessWorkingHoursRowIn(BaseModel):
    weekday: int = Field(..., ge=0, le=6)
    start_time: str
    end_time: str


class BusinessWorkingHoursBulkSet(BaseModel):
    rows: List[BusinessWorkingHoursRowIn]


class BusinessWorkingHoursRowDB(BusinessWorkingHoursRowIn):
    business_id: str


# ==========================================================
# AVAILABILITY EXCEPTIONS
# ==========================================================

AvailabilityExceptionType = Literal[
    "holiday",
    "vacation",
    "maintenance",
    "impediment",
    "medical_leave",
]


class AvailabilityExceptionCreate(BaseModel):
    staff_id: Optional[str] = None
    starts_at_local: str
    ends_at_local: str
    reason: Optional[str] = None
    type: AvailabilityExceptionType


class AvailabilityExceptionCreateDB(AvailabilityExceptionCreate):
    business_id: str


class AvailabilityExceptionUpdate(BaseModel):
    starts_at_local: Optional[str] = None
    ends_at_local: Optional[str] = None
    reason: Optional[str] = None
    type: Optional[AvailabilityExceptionType] = None


# ==========================================================
# APPOINTMENTS ADMIN
# ==========================================================

AppointmentStatus = Literal["confirmed", "completed", "cancelled", "no_show"]


class AppointmentUpdateStatus(BaseModel):
    status: AppointmentStatus


class AppointmentReschedule(BaseModel):
    starts_at_local: str


class AppointmentCreate(BaseModel):
    staff_id: str
    service_id: str
    starts_at_local: str
    ends_at_local: str
    customer_phone_e164: str
    customer_name: Optional[str] = None


# ==========================================================
# FINANCE MOVEMENTS
# ==========================================================

FinanceMovementType = Literal["income", "expense"]

FinanceMovementCategory = Literal[
    "manual_service_income",
    "product_sales",
    "partnership_income",
    "other_income",
    "rent",
    "utilities",
    "materials",
    "salaries",
    "marketing",
    "software",
    "other_expense",
]

FinanceMovementRecurringFrequency = Literal["weekly", "monthly", "yearly"]

ProfitabilityPeriod = Literal["day", "week", "month"]


class FinanceMovementCreate(BaseModel):
    type: FinanceMovementType
    category: FinanceMovementCategory
    description: str = Field(..., min_length=1, max_length=255)
    amount: float = Field(..., gt=0)
    date: str
    recurring: bool = False
    recurring_frequency: Optional[FinanceMovementRecurringFrequency] = None
    recurring_interval: Optional[int] = Field(default=None, ge=1)

    def model_post_init(self, __context: Any) -> None:
        if self.recurring:
            if self.recurring_frequency is None:
                raise ValueError("recurring_frequency é obrigatório quando recurring=true")
            if self.recurring_interval is None:
                raise ValueError("recurring_interval é obrigatório quando recurring=true")
        else:
            if self.recurring_frequency is not None or self.recurring_interval is not None:
                raise ValueError(
                    "recurring_frequency e recurring_interval só podem existir quando recurring=true"
                )


class FinanceMovementOut(BaseModel):
    id: str
    business_id: str
    type: FinanceMovementType
    category: FinanceMovementCategory
    description: str
    amount: float
    date: str
    recurring: bool
    recurring_frequency: Optional[FinanceMovementRecurringFrequency] = None
    recurring_interval: Optional[int] = None
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


class FinanceMovementsListOut(BaseModel):
    period: ProfitabilityPeriod
    items: List[FinanceMovementOut]