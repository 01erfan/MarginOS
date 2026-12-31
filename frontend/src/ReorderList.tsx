import type { Product } from "./api";
import { numberFa } from "./format";

export const productListLimit = 200;
const quantityFormat = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 3 });

// Stock is DECIMAL(18,3); comparing floats can erase a difference of one thousandth.
function thousandths(quantity: string) {
  const [whole, fraction = ""] = quantity.split(".");
  return BigInt(whole + fraction.padEnd(3, "0"));
}

export default function ReorderList({ products, status, onPurchase }: {
  products: Product[];
  status: "pending" | "error" | "success";
  onPurchase: (product: Product) => void;
}) {
  const rows = status === "success" ? products.flatMap(product => {
    const stock = thousandths(product.quantity);
    const threshold = thousandths(product.min_quantity);
    if (stock > threshold) return [];
    const priority = stock <= 0n ? 0 : stock < threshold ? 1 : 2;
    return [{ product, priority }];
  }).sort((a, b) => a.priority - b.priority) : [];

  return (
    <section className="panel list-panel" aria-labelledby="reorder-title">
      <div className="panel-heading compact">
        <div>
          <span className="section-kicker">تأمین کالا</span>
          <h2 id="reorder-title">فهرست پیگیری خرید</h2>
          <p>مبنای فهرست، موجودی ثبت‌شده و حد سفارش هر کالاست، نه پیش‌بینی تقاضا.</p>
        </div>
      </div>
      {status === "pending" ? <p role="status">در حال دریافت موجودی کالاها…</p>
        : status === "error" ? <p role="alert">دریافت موجودی کالاها ناموفق بود؛ فهرست قابل بررسی نیست.</p>
        : <>
          <p>{numberFa(products.length)} کالا بررسی شد؛ {numberFa(rows.length)} کالا در حد سفارش یا پایین‌تر است.</p>
          {products.length >= productListLimit && <p>فقط {numberFa(productListLimit)} کالای دریافت‌شده بررسی شده‌اند. ممکن است کالاهای دیگری نیاز به تأمین داشته باشند.</p>}
          {rows.length > 0 && <div className="table-wrap">
            <table aria-labelledby="reorder-title">
              <thead><tr><th>کالا</th><th>وضعیت</th><th>موجودی فعلی</th><th>حد سفارش</th><th>اقدام</th></tr></thead>
              <tbody>{rows.map(({ product, priority }) => (
                <tr key={product.id}>
                  <td><b>{product.name}</b>{product.sku && <> · <bdi>{product.sku}</bdi></>}</td>
                  <td>{["ناموجود", "زیر حد سفارش", "در حد سفارش"][priority]}</td>
                  <td>{quantityFormat.format(product.quantity as Intl.StringNumericLiteral)} {product.unit}</td>
                  <td>{quantityFormat.format(product.min_quantity as Intl.StringNumericLiteral)} {product.unit}</td>
                  <td><button type="button" className="button secondary" aria-label={`فرم خرید ${product.name}`} onClick={() => onPurchase(product)}>فرم خرید</button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>}
        </>}
    </section>
  );
}
