from decimal import Decimal

from app.finance import profit_summary, target_price, weighted_average_cost


def test_historical_and_replacement_profit_are_separate():
    result = profit_summary(Decimal("1"), Decimal("11000000"), Decimal("10000000"), Decimal("11500000"))
    assert result["historical_profit"] == Decimal("1000000.00")
    assert result["replacement_profit"] == Decimal("-500000.00")


def test_discount_reduces_revenue_and_profit():
    result = profit_summary(Decimal("2"), Decimal("100"), Decimal("60"), Decimal("75"), Decimal("10"))
    assert result["net_revenue"] == Decimal("190.00")
    assert result["historical_profit"] == Decimal("70.00")


def test_target_price_uses_margin_not_markup():
    assert target_price(Decimal("100"), Decimal("20")) == Decimal("125.00")


def test_weighted_average_cost():
    assert weighted_average_cost(Decimal("2"), Decimal("10"), Decimal("2"), Decimal("14")) == Decimal("12.00")
