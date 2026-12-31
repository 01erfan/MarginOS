from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator
from sqlalchemy.orm import Session

from .ledger import Journal, post


Amount = Annotated[Decimal, Field(ge=0, max_digits=18, decimal_places=2, allow_inf_nan=False)]


class VoucherLine(BaseModel):
    model_config = ConfigDict(extra="forbid")

    account: Literal["cash", "equity", "expense"]
    debit: Amount = Decimal(0)
    credit: Amount = Decimal(0)
    contact_id: None = None

    @model_validator(mode="after")
    def one_positive_side(self):
        if bool(self.debit) == bool(self.credit):
            raise ValueError("در هر سطر دقیقاً یک مبلغ بدهکار یا بستانکار وارد کنید")
        return self


class VoucherCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    description: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=500)]
    lines: list[VoucherLine] = Field(min_length=2, max_length=20)

    @field_validator("description")
    @classmethod
    def meaningful_description(cls, value: str) -> str:
        if not any(char.isalpha() for char in value):
            raise ValueError("شرح سند باید شامل توضیح متنی باشد")
        return value


def create_voucher(db: Session, tenant_id: int, data: VoucherCreate) -> Journal:
    lines = [(line.account, line.debit - line.credit, None) for line in data.lines]
    net: dict[str, Decimal] = {}
    for account, amount, _ in lines:
        net[account] = net.get(account, Decimal(0)) + amount
    if not any(net.values()):
        raise ValueError("این سند مانده هیچ حسابی را تغییر نمی‌دهد")
    journal = post(db, tenant_id, "voucher", None, data.description, lines)
    assert journal is not None  # At least one account has a nonzero change.
    return journal
