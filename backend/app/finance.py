from decimal import Decimal, ROUND_HALF_UP

CENT = Decimal("0.01")


def money(value: Decimal | str | int) -> Decimal:
    return Decimal(value).quantize(CENT, rounding=ROUND_HALF_UP)


def profit_summary(quantity: Decimal, sale_price: Decimal, historical_cost: Decimal,
                   replacement_cost: Decimal | None, discount: Decimal = Decimal("0")) -> dict:
    revenue = money(quantity * sale_price - discount)
    historical_profit = money(revenue - quantity * historical_cost)
    replacement_profit = None if replacement_cost is None else money(revenue - quantity * replacement_cost)
    margin = None if revenue == 0 else (historical_profit / revenue * 100).quantize(CENT, rounding=ROUND_HALF_UP)
    replacement_margin = None if replacement_profit is None or revenue == 0 else (
        replacement_profit / revenue * 100).quantize(CENT, rounding=ROUND_HALF_UP)
    return {
        "net_revenue": revenue,
        "historical_profit": historical_profit,
        "replacement_profit": replacement_profit,
        "gross_margin_percent": margin,
        "replacement_margin_percent": replacement_margin,
    }


def target_price(cost: Decimal, target_margin_percent: Decimal) -> Decimal:
    margin = target_margin_percent / Decimal("100")
    if margin < 0 or margin >= 1:
        raise ValueError("حاشیه سود باید بین صفر تا کمتر از صد درصد باشد")
    return money(cost / (Decimal("1") - margin))


def weighted_average_cost(old_quantity: Decimal, old_cost: Decimal,
                          received_quantity: Decimal, received_cost: Decimal) -> Decimal:
    total = old_quantity + received_quantity
    if total <= 0:
        return Decimal("0.00")
    return money((old_quantity * old_cost + received_quantity * received_cost) / total)
