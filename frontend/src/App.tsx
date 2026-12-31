import { useEffect, useState } from "react";
import ReorderList, { productListLimit } from "./ReorderList";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpLeft,
  ArrowUpRight,
  BarChart3,
  Bell,
  Boxes,
  BriefcaseBusiness,
  Check,
  ChevronDown,
  CircleHelp,
  Clock3,
  FileSpreadsheet,
  Gauge,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  MoreHorizontal,
  Package,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Sun,
  Truck,
  Users,
  X,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from "recharts";
import {
  CriticalProduct,
  ApiError,
  InventoryMovement,
  numberFa,
  Product,
  request,
  SaleResult,
  toman,
} from "./api";
import { QuoteDesk } from './QuoteDesk';

type Page =
  | "dashboard"
  | "products"
  | "sales"
  | "purchases"
  | "inventory"
  | "customers"
  | "suppliers"
  | "pricing"
  | "reports"
  | "assistant"
  | "finance"
  | "settings";
const navGroups = [
  {
    label: "کسب‌وکار",
    items: [
      { id: "dashboard", label: "نمای کلی", icon: LayoutDashboard },
      { id: "products", label: "کالاها", icon: Package },
      { id: "sales", label: "فروش", icon: ShoppingBag },
      { id: "purchases", label: "خرید", icon: ShoppingCart },
      { id: "inventory", label: "موجودی و گردش", icon: Boxes },
    ],
  },
  {
    label: "ارتباطات",
    items: [
      { id: "customers", label: "مشتریان", icon: Users },
      { id: "suppliers", label: "تأمین‌کنندگان", icon: Truck },
    ],
  },
  {
    label: "تحلیل و تصمیم",
    items: [
      { id: "pricing", label: "هوشمندی قیمت", icon: Gauge },
      { id: "reports", label: "گزارش‌ها", icon: BarChart3 },
      { id: "assistant", label: "دستیار کسب‌وکار", icon: Sparkles },
      { id: "finance", label: "مالی و نقدینگی", icon: BriefcaseBusiness },
    ],
  },
];
const titles: Record<Page, string> = {
  dashboard: "نمای کلی",
  products: "مدیریت کالاها",
  sales: "فروش",
  purchases: "خرید",
  inventory: "موجودی و گردش",
  customers: "مشتریان",
  suppliers: "تأمین‌کنندگان",
  pricing: "هوشمندی قیمت",
  reports: "گزارش‌ها",
  assistant: "دستیار کسب‌وکار",
  finance: "مالی و نقدینگی",
  settings: "تنظیمات کسب‌وکار",
};
type Dashboard = {
  sales_total: string;
  historical_profit: string;
  replacement_profit: string | null;
  replacement_priced_sales: number;
  inventory_value: string;
  low_stock_count: number;
  critical_products: CriticalProduct[];
  product_count: number;
  sale_count: number;
};
type Contact = { id: number; name: string; phone: string; notes: string };
type Profile = { email: string; role: string; business_name: string };
type SalesSummary = {
  sale_count: number;
  net_revenue: string;
  historical_profit: string;
  replacement_profit: string | null;
  replacement_priced_sales: number;
};

function AuthScreen({ onAuth }: { onAuth: (business: string) => void }) {
  const [isRegister, setIsRegister] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    business_name: "",
    email: "",
    password: "",
  });
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: () =>
      request<{ access_token: string; business_name: string }>(
        `/api/auth/${isRegister ? "register" : "login"}`,
        {
          method: "POST",
          body: JSON.stringify(
            isRegister ? form : { email: form.email, password: form.password },
          ),
        },
      ),
    onSuccess: (data) => {
      localStorage.setItem("marginos-token", data.access_token);
      queryClient.clear();
      onAuth(data.business_name);
    },
    onError: (e) => setError((e as Error).message),
  });
  return (
    <main className="auth-screen" dir="rtl">
      <div className="auth-brand">
        <div className="brand-mark">
          <Activity size={21} />
        </div>
        <span>حاشیه‌بان</span>
        <small>MarginOS</small>
      </div>
      <section className="auth-card">
        <div className="auth-icon">
          <BriefcaseBusiness size={22} />
        </div>
        <p className="eyebrow">مدیریت هوشمند کسب‌وکار</p>
        <h1>{isRegister ? "فضای کسب‌وکارت را بساز" : "خوش برگشتی"}</h1>
        <p className="muted">
          {isRegister
            ? "برای شروع، اطلاعات کسب‌وکارت را وارد کن."
            : "برای ادامه وارد حساب خودت شو."}
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setError("");
            mutation.mutate();
          }}
        >
          {isRegister && (
            <label>
              نام کسب‌وکار
              <input
                autoComplete="organization"
                required
                minLength={2}
                value={form.business_name}
                onChange={(e) =>
                  setForm({ ...form, business_name: e.target.value })
                }
                placeholder="مثلاً پخش الکتریکی نور"
              />
            </label>
          )}
          <label>
            ایمیل
            <input
              type="email"
              autoComplete="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="name@business.ir"
            />
          </label>
          <label>
            رمز عبور
            <input
              type="password"
              autoComplete={isRegister ? "new-password" : "current-password"}
              minLength={isRegister ? 10 : 1}
              required
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder={isRegister ? "حداقل ۱۰ نویسه" : "رمز عبور"}
            />
          </label>
          {error && <div className="inline-error">{error}</div>}
          <button className="button primary full" disabled={mutation.isPending}>
            {mutation.isPending
              ? "در حال اتصال…"
              : isRegister
                ? "ساخت فضای کسب‌وکار"
                : "ورود به حساب"}
            <ArrowLeft size={16} />
          </button>
        </form>
        <div className="auth-switch">
          {isRegister ? "از قبل حساب داری؟" : "حساب کاربری نداری؟"}{" "}
          <button
            onClick={() => {
              setIsRegister(!isRegister);
              setError("");
            }}
          >
            {isRegister ? "وارد شو" : "ثبت‌نام کن"}
          </button>
        </div>
        <div className="security-note">
          <ShieldCheck size={15} /> اطلاعات هر کسب‌وکار جداگانه و امن نگهداری
          می‌شود.
        </div>
      </section>
      <footer>قبل از هر معامله، سود واقعی‌ات را بدان.</footer>
    </main>
  );
}

function App() {
  const [token, setToken] = useState(() =>
    localStorage.getItem("marginos-token"),
  );
  const [page, setPage] = useState<Page>("dashboard");
  const [mobileNav, setMobileNav] = useState(false);
  const [dark, setDark] = useState(false);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<
    "product" | "sale" | "purchase" | "customer" | "supplier" | { purchase: Product } | null
  >(null);
  const [toast, setToast] = useState("");
  const queryClient = useQueryClient();
  const me = useQuery({
    queryKey: ["me"],
    queryFn: () => request<Profile>("/api/auth/me"),
    enabled: !!token,
  });
  const business = me.data?.business_name ?? "";
  useEffect(() => {
    if (token && me.error instanceof ApiError && me.error.status === 401 && localStorage.getItem('marginos-token') === token) {
      localStorage.removeItem('marginos-token');
      localStorage.removeItem('marginos-business');
      setToken(null);
      setModal(null);
      setSearch('');
      setPage('dashboard');
      queryClient.clear();
    }
  }, [me.error, token, queryClient]);
  const health = useQuery({
    queryKey: ["health"],
    queryFn: () => request<{ status: string }>("/api/health"),
    enabled: !!token,
    refetchInterval: 60_000,
  });
  const healthy = health.isSuccess && health.data.status === "ok";
  const healthLabel = health.isPending ? "در حال بررسی اتصال…" : healthy ? "سامانه پاسخ‌گو است" : "خطا در اتصال به سامانه";
  const dashboard = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => request<Dashboard>("/api/dashboard"),
    enabled: !!token,
  });
  const productFilter = page === "products" ? search : "";
  const products = useQuery({
    queryKey: ["products", productFilter],
    queryFn: () =>
      request<Product[]>(
        `/api/products?q=${encodeURIComponent(productFilter)}&limit=${productListLimit}`,
      ),
    enabled: !!token,
  });
  const sales = useQuery({
    queryKey: ["sales"],
    queryFn: () => request<SaleResult[]>("/api/sales?limit=200"),
    enabled: !!token,
  });
  const salesSummary = useQuery({
    queryKey: ["sales-summary"],
    queryFn: () => request<SalesSummary>("/api/sales/summary"),
    enabled: !!token,
  });
  const dailySales = useQuery({
    queryKey: ["sales-daily"],
    queryFn: () =>
      request<{ date: string; net_revenue: string }[]>(
        "/api/analytics/sales-daily",
      ),
    enabled: !!token,
  });
  const movements = useQuery({
    queryKey: ["movements"],
    queryFn: () => request<InventoryMovement[]>("/api/inventory/movements"),
    enabled: !!token,
  });
  const logout = () => {
    localStorage.removeItem("marginos-token");
    localStorage.removeItem("marginos-business");
    setToken(null);
    setSearch("");
    queryClient.clear();
  };
  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 3200);
  };
  const authSuccess = (name: string) => {
    setToken(localStorage.getItem("marginos-token"));
    notify(`فضای ${name} آماده است`);
  };

  if (!token) return <AuthScreen onAuth={authSuccess} />;
  const today = new Date();
  return (
    <div className={`app-shell ${dark ? "dark" : ""}`} dir="rtl">
      {mobileNav && (
        <button
          className="nav-scrim"
          aria-label="بستن منو"
          onClick={() => setMobileNav(false)}
        />
      )}
      <aside className={`sidebar ${mobileNav ? "open" : ""}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">
            <Activity size={20} />
          </div>
          <div>
            <strong>حاشیه‌بان</strong>
            <span>
              MarginOS <i>AI</i>
            </span>
          </div>
          <button
            className="icon-button mobile-close"
            onClick={() => setMobileNav(false)}
          >
            <X size={18} />
          </button>
        </div>
        <button className="workspace-switch">
          <span className="workspace-avatar">
            {business.slice(0, 1) || "ک"}
          </span>
          <span className="workspace-name">
            <b>{business || "کسب‌وکار من"}</b>
            <small>پلن شروع</small>
          </span>
          <ChevronDown size={15} />
        </button>
        <div className="nav-scroll">
          {navGroups.map((group) => (
            <div className="nav-group" key={group.label}>
              <span className="nav-label">{group.label}</span>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    className={`nav-item ${page === item.id ? "active" : ""}`}
                    onClick={() => {
                      setPage(item.id as Page);
                      setMobileNav(false);
                    }}
                  >
                    <Icon size={17} />
                    <span>{item.label}</span>
                    {item.id === "pricing" &&
                      (dashboard.data?.critical_products.length ?? 0) > 0 && (
                        <i className="nav-count">
                          {dashboard.data?.critical_products.length}
                        </i>
                      )}
                  </button>
                );
              })}
            </div>
          ))}
          <div className="nav-group">
            <span className="nav-label">حساب کاربری</span>
            <button
              className={`nav-item ${page === "settings" ? "active" : ""}`}
              onClick={() => setPage("settings")}
            >
              <Settings size={17} />
              <span>تنظیمات</span>
            </button>
          </div>
        </div>
        <div className="sidebar-bottom">
          <div className="plan-card">
            <div className="plan-icon">
              <Sparkles size={16} />
            </div>
            <div>
              <b>هوشمندی بیشتر</b>
              <small>با پلن حرفه‌ای، یک قدم جلوتر.</small>
            </div>
            <ArrowLeft size={15} />
          </div>
          <div className="profile-row">
            <div className="profile-avatar">{(business || "ک")[0]}</div>
            <div className="profile-text">
              <b>{business || "مدیر کسب‌وکار"}</b>
              <small>مدیر کل</small>
            </div>
            <button className="icon-button" title="خروج" onClick={logout}>
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-start">
            <button
              className="icon-button mobile-menu"
              onClick={() => setMobileNav(true)}
            >
              <Menu size={20} />
            </button>
            <div className="breadcrumbs">
              <span>فضای کاری</span>
              <span className="crumb-sep">/</span>
              <b>{titles[page]}</b>
            </div>
          </div>
          <div className="topbar-actions">
            <div className="today-pill" title={healthLabel}>
              <span className="status-dot" style={healthy ? undefined : { background: health.isPending ? "var(--muted)" : "#c44", boxShadow: "none" }} /> {healthLabel}
              <span className="pill-divider" /> {today.toLocaleDateString("fa-IR-u-ca-persian", { dateStyle: "long" })}
            </div>
            <button
              className="icon-button theme-toggle"
              title="تغییر پوسته"
              onClick={() => setDark(!dark)}
            >
              {dark ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <button
              className="icon-button notification-button"
              title="اعلان‌ها"
              onClick={() => setPage("pricing")}
            >
              <Bell size={17} />
              <i />
            </button>
            <span className="top-avatar">{(business || "ک")[0]}</span>
          </div>
        </header>
        <div className="page-content">
          <div className="page-heading">
            <div>
              <div className="date-caption">
                <span className="date-dot" />{" "}
                {new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
                  dateStyle: "full",
                }).format(today)}{" "}
                <span className="heading-line" /> اطلاعات کسب‌وکار
              </div>
              <h1>
                {page === "dashboard" ? (
                  <>
                    تصویر روشن‌تری از <em>سودت</em> داشته باش.
                  </>
                ) : (
                  titles[page]
                )}
              </h1>
              <p>
                {page === "dashboard"
                  ? "خلاصه‌ای از وضعیت مالی و عملیاتی کسب‌وکارت در یک نگاه."
                  : pageDescription(page)}
              </p>
            </div>
            <div className="heading-actions">
              {page === "dashboard" && (
                <button
                  className="button secondary"
                  onClick={() => setPage("reports")}
                >
                  <FileSpreadsheet size={16} /> گزارش عملکرد{" "}
                  <ChevronDown size={14} />
                </button>
              )}
              {page === "products" && (
                <button
                  className="button primary"
                  onClick={() => setModal("product")}
                >
                  <Plus size={17} /> کالای جدید
                </button>
              )}
              {page === "sales" && (
                <button
                  className="button primary"
                  onClick={() => setModal("sale")}
                >
                  <Plus size={17} /> ثبت فروش
                </button>
              )}
              {page === "purchases" && (
                <button
                  className="button primary"
                  onClick={() => setModal("purchase")}
                >
                  <Plus size={17} /> ثبت خرید
                </button>
              )}
              {page === "customers" && (
                <button
                  className="button primary"
                  onClick={() => setModal("customer")}
                >
                  <Plus size={17} /> مشتری جدید
                </button>
              )}
              {page === "suppliers" && (
                <button
                  className="button primary"
                  onClick={() => setModal("supplier")}
                >
                  <Plus size={17} /> تأمین‌کننده جدید
                </button>
              )}
            </div>
          </div>
          {dashboard.isError && (
            <div className="error-banner">
              <AlertTriangle size={18} />
              <span>{(dashboard.error as Error).message}</span>
              <button onClick={() => dashboard.refetch()}>تلاش دوباره</button>
            </div>
          )}
          {page === "dashboard" && (
            <DashboardPage
              data={dashboard.data}
              products={products.data ?? []}
              dailySales={dailySales.data ?? []}
              loading={dashboard.isLoading || dailySales.isLoading}
              onPage={setPage}
              onCreateSale={() => setModal("sale")}
            />
          )}
          {page === "products" && (
            <ProductsPage
              products={products.data ?? []}
              loading={products.isLoading}
              search={search}
              setSearch={setSearch}
              onDelete={async (id) => {
                if (!confirm("این کالا حذف نرم می‌شود. ادامه می‌دهی؟")) return;
                try {
                  await request(`/api/products/${id}`, { method: "DELETE" });
                  await queryClient.invalidateQueries({
                    queryKey: ["products"],
                  });
                  await queryClient.invalidateQueries({
                    queryKey: ["dashboard"],
                  });
                  notify("کالا با موفقیت حذف شد");
                } catch (e) {
                  notify((e as Error).message);
                }
              }}
            />
          )}
          {page === "sales" && (
            <SalesPage
              sales={sales.data ?? []}
              summary={salesSummary.data}
              products={products.data ?? []}
              loading={sales.isLoading || salesSummary.isLoading}
              onCreate={() => setModal("sale")}
            />
          )}
          {page === "purchases" && (
            <PurchasesPage
              products={products.data ?? []}
              onCreate={() => setModal("purchase")}
            />
          )}
          {page === "inventory" && (
            <InventoryPage
              products={products.data ?? []}
              productStatus={products.status}
              onPurchase={(purchase) => setModal({ purchase })}
              productCount={dashboard.data?.product_count}
              lowStockCount={dashboard.data?.low_stock_count}
              movements={movements.data ?? []}
              inventoryValue={dashboard.data?.inventory_value}
              onPage={setPage}
            />
          )}
          {(page === "customers" || page === "suppliers") && (
            <ContactsPage
              key={page}
              kind={page === "customers" ? "customer" : "supplier"}
              onCreate={() =>
                setModal(page === "customers" ? "customer" : "supplier")
              }
            />
          )}
          {page === "pricing" && <PricingPage products={products.data ?? []} />}
          {page === "reports" && (
            <ReportsPage
              data={dashboard.data}
              sales={sales.data ?? []}
              summary={salesSummary.data}
            />
          )}
          {page === "assistant" && <AssistantPage />}
          {page === "finance" && <FinancePage data={dashboard.data} />}
          {page === "settings" && (
            <SettingsPage
              profile={me.data}
              healthLabel={healthLabel}
              healthClass={health.isPending ? "" : healthy ? "positive" : "negative"}
            />
          )}
          <footer className="page-footer">
            <span>حاشیه‌بان · تصمیم بهتر، سود واقعی‌تر</span>
            <span>تمام مبالغ به تومان</span>
          </footer>
        </div>
      </main>
      {modal && (
        <EntryModal
          type={typeof modal === "object" ? "purchase" : modal}
          purchaseProduct={typeof modal === "object" ? modal.purchase : undefined}
          products={products.data ?? []}
          onClose={() => setModal(null)}
          onSuccess={async (msg) => {
            setModal(null);
            await Promise.all([
              queryClient.invalidateQueries({ queryKey: ["products"] }),
              queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
              queryClient.invalidateQueries({ queryKey: ["sales"] }),
              queryClient.invalidateQueries({ queryKey: ["sales-summary"] }),
              queryClient.invalidateQueries({ queryKey: ["sales-daily"] }),
              queryClient.invalidateQueries({ queryKey: ["movements"] }),
              queryClient.invalidateQueries({ queryKey: ["contacts"] }),
            ]);
            notify(msg);
          }}
        />
      )}
      {toast && (
        <div className="toast">
          <span>
            <Check size={16} />
          </span>
          {toast}
        </div>
      )}
    </div>
  );
}

function pageDescription(page: Page) {
  return (
    {
      products: "قیمت، موجودی و حاشیه سود هر کالا را یک‌جا مدیریت کن.",
      sales: "فروش‌ها را ثبت کن و سود واقعی هر معامله را ببین.",
      purchases: "خریدها و هزینهٔ جایگزینی کالاها را به‌روز نگه دار.",
      inventory: "گردش و سطح موجودی همهٔ کالاها را رصد کن.",
      customers: "مشتریان و ارتباطات کسب‌وکارت را مدیریت کن.",
      suppliers: "تأمین‌کنندگان و منابع خرید را مدیریت کن.",
      pricing: "پیش از فروش، ریسک قیمت‌گذاری هر کالا را بررسی کن.",
      reports: "گزارش‌ها بر اساس داده‌های واقعی ثبت‌شده در کسب‌وکار.",
      assistant: "برای تحلیل داده‌های واقعی کسب‌وکارت آماده است.",
      finance: "نمای مالی بر پایهٔ فروش‌ها و موجودی ثبت‌شده.",
      settings: "اطلاعات و وضعیت اتصال فضای کاری.",
    } as Record<string, string>
  )[page];
}

function DashboardPage({
  data,
  products,
  dailySales,
  loading,
  onPage,
  onCreateSale,
}: {
  data?: Dashboard;
  products: Product[];
  dailySales: { date: string; net_revenue: string }[];
  loading: boolean;
  onPage: (p: Page) => void;
  onCreateSale: () => void;
}) {
  const metrics = [
    {
      label: "فروش ثبت‌شده",
      value: toman(data?.sales_total),
      icon: ArrowUpLeft,
      change: `${numberFa(data?.sale_count)} فاکتور ثبت‌شده`,
      tone: "blue",
      note: "از ابتدای ثبت اطلاعات",
    },
    {
      label: "سود ناخالص تاریخی",
      value: toman(data?.historical_profit),
      icon: Activity,
      change: "بهای تمام‌شده میانگین موزون",
      tone: "teal",
      note: "مبتنی بر هزینهٔ خرید",
    },
    {
      label: "سود با هزینه جایگزینی",
      value: toman(data?.replacement_profit),
      icon: ArrowDownLeft,
      change:
        data?.replacement_profit == null
          ? "هزینه جایگزینی ثبت نشده"
          : `${numberFa(data.replacement_priced_sales)} فروش با داده معتبر`,
      tone: "amber",
      note: "مبتنی بر آخرین خرید",
    },
    {
      label: "ارزش موجودی",
      value: toman(data?.inventory_value),
      icon: Boxes,
      change: `${numberFa(data?.product_count)} کالای فعال`,
      tone: "violet",
      note: "موجودی × بهای میانگین",
    },
  ];
  const calendar = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    day: "numeric",
    month: "short",
  });
  const chartData = dailySales.map((row) => ({
    day: calendar.format(new Date(`${row.date}T12:00:00`)),
    sales: Number(row.net_revenue),
  }));
  const dateRange = dailySales.length
    ? `${calendar.format(new Date(`${dailySales[0].date}T12:00:00`))} تا ${calendar.format(new Date(`${dailySales.at(-1)?.date}T12:00:00`))}`
    : "با ثبت فروش نمایش داده می‌شود";
  return (
    <>
      <section className="metric-grid">
        {metrics.map((m, i) => {
          const Icon = m.icon;
          return (
            <article className={`metric-card metric-${m.tone}`} key={m.label}>
              <div className="metric-top">
                <span>{m.label}</span>
                <i>
                  <Icon size={17} />
                </i>
              </div>
              <strong className="metric-value">
                {loading ? <span className="skeleton" /> : m.value}
              </strong>
              <div className="metric-bottom">
                <span className="metric-change">
                  <span className="mini-trend">
                    <ArrowUpRight size={12} />
                  </span>
                  {m.change}
                </span>
                <span>{m.note}</span>
              </div>
              <span className="metric-index">۰{i + 1}</span>
            </article>
          );
        })}
      </section>
      <section className="dashboard-grid">
        <article className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <span className="section-kicker">نبض فروش</span>
              <h2>روند فروش ثبت‌شده</h2>
              <p>جمع درآمد خالص فاکتورهای هر روز</p>
            </div>
            <span className="select-button">
              {numberFa(chartData.length)} روز ثبت‌شده
            </span>
          </div>
          <div className="chart-key">
            <span />
            <b>فروش (تومان)</b>
            <small>صرفاً بر اساس فاکتورهای واقعی ثبت‌شده</small>
          </div>
          {chartData.length ? (
            <div className="chart-area">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={chartData}
                  margin={{ top: 12, right: 4, left: 4, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="0%"
                        stopColor="#1b9d90"
                        stopOpacity={0.18}
                      />
                      <stop offset="95%" stopColor="#1b9d90" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    vertical={false}
                    stroke="var(--line)"
                    strokeDasharray="3 5"
                  />
                  <XAxis
                    dataKey="day"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "var(--muted)", fontSize: 10 }}
                    dy={10}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "var(--panel)",
                      border: "1px solid var(--line)",
                      borderRadius: 12,
                      fontFamily: "Vazirmatn",
                    }}
                    formatter={(v: number) => [toman(v), "فروش"]}
                  />
                  <Area
                    type="monotone"
                    dataKey="sales"
                    stroke="#168b82"
                    strokeWidth={2.5}
                    fill="url(#salesFill)"
                    activeDot={{
                      r: 5,
                      fill: "#fff",
                      stroke: "#168b82",
                      strokeWidth: 2,
                    }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="chart-empty">
              <BarChart3 size={24} />
              <b>
                {loading
                  ? "در حال بارگذاری فروش…"
                  : "هنوز فاکتور فروشی ثبت نشده"}
              </b>
              <span>
                پس از ثبت معامله، روند روزانهٔ واقعی اینجا نمایش داده می‌شود.
              </span>
            </div>
          )}
          <div className="chart-foot">
            <span>
              <Clock3 size={13} /> بازهٔ ثبت: {dateRange}
            </span>
            <span>ارقام این نمودار ساختگی نیستند.</span>
          </div>
        </article>
        <article className="panel risk-panel">
          <div className="panel-heading">
            <div>
              <span className="section-kicker risk-kicker">نیازمند توجه</span>
              <h2>ریسک قیمت‌گذاری</h2>
              <p>فروش زیر هزینهٔ جایگزینی</p>
            </div>
            <span
              className={`risk-total ${(data?.critical_products.length ?? 0) ? "has-risk" : ""}`}
            >
              {numberFa(data?.critical_products.length)} <small>کالا</small>
            </span>
          </div>
          {loading ? (
            <div className="table-loading">
              <span className="skeleton" />
              <span className="skeleton" />
            </div>
          ) : (data?.critical_products.length ?? 0) ? (
            <div className="risk-list">
              {data?.critical_products.slice(0, 4).map((p) => (
                <div className="risk-row" key={p.id}>
                  <span className="risk-product-mark">{p.name[0]}</span>
                  <span className="risk-product">
                    <b>{p.name}</b>
                    <small>موجودی {numberFa(Number(p.quantity))}</small>
                  </span>
                  <span className="risk-prices">
                    <b>{toman(p.sale_price)}</b>
                    <small>خرید جدید {toman(p.replacement_cost)}</small>
                  </span>
                  <span className="risk-level">بحرانی</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-risk">
              <div>
                <ShieldCheck size={23} />
              </div>
              <b>ریسک بحرانی شناسایی نشد</b>
              <span>برای شناسایی دقیق، قیمت جایگزینی کالاها را ثبت کن.</span>
            </div>
          )}
          <button className="panel-link" onClick={() => onPage("pricing")}>
            مشاهده تحلیل قیمت‌ها <ArrowLeft size={14} />
          </button>
        </article>
      </section>
      <section className="dashboard-bottom">
        <article className="panel products-panel">
          <div className="panel-heading compact">
            <div>
              <span className="section-kicker">کاتالوگ</span>
              <h2>وضعیت موجودی کالاها</h2>
            </div>
            <button className="text-action" onClick={() => onPage("products")}>
              همهٔ کالاها <ArrowLeft size={14} />
            </button>
          </div>
          {products.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>نام کالا</th>
                    <th>دسته‌بندی</th>
                    <th>موجودی</th>
                    <th>بهای خرید</th>
                    <th>قیمت فروش</th>
                    <th>وضعیت</th>
                  </tr>
                </thead>
                <tbody>
                  {products.slice(0, 5).map((p) => (
                    <tr key={p.id}>
                      <td>
                        <span className="product-cell">
                          <span className="product-thumb">{p.name[0]}</span>
                          <b>{p.name}</b>
                        </span>
                      </td>
                      <td>{p.category}</td>
                      <td>
                        <b>{numberFa(Number(p.quantity))}</b> {p.unit}
                      </td>
                      <td>{toman(p.cost)}</td>
                      <td>{toman(p.sale_price)}</td>
                      <td>
                        <StatusBadge product={p} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={Package}
              title="هنوز کالایی ثبت نشده"
              text="اولین کالا را ثبت کن تا موجودی و حاشیه سود را دنبال کنی."
              action="مشاهده کالاها"
              onClick={() => onPage("products")}
            />
          )}
        </article>
        <article className="panel quick-panel">
          <div className="panel-heading compact">
            <div>
              <span className="section-kicker">میان‌بر</span>
              <h2>کارهای پرتکرار</h2>
            </div>
            <MoreHorizontal size={18} />
          </div>
          <button className="quick-action" onClick={() => onPage("products")}>
            <span className="quick-icon quick-green">
              <Package size={17} />
            </span>
            <span>
              <b>ثبت کالای جدید</b>
              <small>قیمت خرید، فروش و موجودی</small>
            </span>
            <ArrowLeft size={15} />
          </button>
          <button className="quick-action" onClick={onCreateSale}>
            <span className="quick-icon quick-blue">
              <ShoppingBag size={17} />
            </span>
            <span>
              <b>ثبت فاکتور فروش</b>
              <small>محاسبهٔ خودکار سود هر معامله</small>
            </span>
            <ArrowLeft size={15} />
          </button>
          <button className="quick-action" onClick={() => onPage("pricing")}>
            <span className="quick-icon quick-amber">
              <Gauge size={17} />
            </span>
            <span>
              <b>بررسی قیمت پیشنهادی</b>
              <small>مقایسه با هزینهٔ جایگزینی</small>
            </span>
            <ArrowLeft size={15} />
          </button>
          <div className="data-source">
            <span className="data-source-icon">
              <ShieldCheck size={15} />
            </span>
            <span>
              <b>گزارش بر پایهٔ دادهٔ واقعی</b>
              <small>اطلاعات از فضای کاری شما خوانده می‌شود.</small>
            </span>
          </div>
        </article>
      </section>
      <section className="insight-strip">
        <span className="insight-icon">
          <Sparkles size={16} />
        </span>
        <span>
          <b>یک نکته برای تصمیم بهتر</b>
          <small>
            {data?.replacement_profit == null
              ? "برای محاسبهٔ سود جایگزینی، آخرین هزینهٔ خرید هر کالا را در بخش خرید ثبت کن."
              : `سود تاریخی و جایگزینی از ${numberFa(data.replacement_priced_sales)} فروش اخیر با اطلاعات معتبر محاسبه شده‌اند.`}
          </small>
        </span>
        <button onClick={() => onPage("assistant")}>
          گفت‌وگو با دستیار <ArrowLeft size={13} />
        </button>
      </section>
    </>
  );
}

function ProductsPage({
  products,
  loading,
  search,
  setSearch,
  onDelete,
}: {
  products: Product[];
  loading: boolean;
  search: string;
  setSearch: (s: string) => void;
  onDelete: (id: number) => void;
}) {
  const [category, setCategory] = useState("همهٔ دسته‌ها");
  const categories = [
    "همهٔ دسته‌ها",
    ...new Set(products.map((p) => p.category)),
  ];
  const visible = products.filter(
    (p) => category === "همهٔ دسته‌ها" || category === p.category,
  );
  return (
    <section className="panel list-panel">
      <div className="list-toolbar">
        <div className="search-field">
          <Search size={16} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جست‌وجوی نام کالا یا SKU…"
          />
          <kbd>⌘ K</kbd>
        </div>
        <div className="toolbar-filters">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <button
            className="button secondary small-button"
            onClick={() => exportCsv(products)}
          >
            <FileSpreadsheet size={15} /> خروجی CSV
          </button>
        </div>
      </div>
      {loading ? (
        <LoadingRows />
      ) : visible.length ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>کالا / SKU</th>
                <th>دسته‌بندی</th>
                <th>موجودی</th>
                <th>حد سفارش</th>
                <th>بهای تاریخی</th>
                <th>هزینه جایگزینی</th>
                <th>قیمت فروش</th>
                <th>حاشیه سود جایگزینی</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => (
                <tr key={p.id}>
                  <td>
                    <span className="product-cell">
                      <span className="product-thumb">{p.name[0]}</span>
                      <span>
                        <b>{p.name}</b>
                        <small className="sku">
                          {p.sku || `SKU-${numberFa(p.id)}`}
                        </small>
                      </span>
                    </span>
                  </td>
                  <td>{p.category}</td>
                  <td>
                    <b>{numberFa(Number(p.quantity))}</b> {p.unit}
                  </td>
                  <td>
                    {numberFa(Number(p.min_quantity))} {p.unit}
                  </td>
                  <td>{toman(p.cost)}</td>
                  <td>{toman(p.replacement_cost)}</td>
                  <td>{toman(p.sale_price)}</td>
                  <td>
                    {p.replacement_margin_percent == null ? (
                      <span className="tag neutral">داده ناکافی</span>
                    ) : (
                      <span
                        className={`margin-cell ${Number(p.replacement_margin_percent) < 0 ? "negative" : Number(p.replacement_margin_percent) < 10 ? "caution" : ""}`}
                      >
                        {numberFa(Number(p.replacement_margin_percent), 1)}٪
                      </span>
                    )}
                  </td>
                  <td>
                    <button
                      className="icon-button row-menu"
                      onClick={() => onDelete(p.id)}
                      title="حذف نرم"
                    >
                      <MoreHorizontal size={18} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="table-pagination">
            <span>
              نمایش {numberFa(visible.length)} از {numberFa(products.length)}{" "}
              کالا · حداکثر ۲۰۰
            </span>
            <div>
              <button disabled>قبلی</button>
              <button className="page-number">۱</button>
              <button disabled>بعدی</button>
            </div>
          </div>
        </div>
      ) : (
        <EmptyState
          icon={Package}
          title={search ? "کالایی پیدا نشد" : "فهرست کالاها خالی است"}
          text={
            search
              ? "عبارت جست‌وجو را تغییر بده."
              : "با ثبت اولین کالا، قیمت، موجودی و سود آن را دنبال کن."
          }
        />
      )}
    </section>
  );
}

function SalesPage({
  sales,
  summary,
  products,
  loading,
  onCreate,
}: {
  sales: SaleResult[];
  summary?: SalesSummary;
  products: Product[];
  loading: boolean;
  onCreate: () => void;
}) {
  return (
    <div className="stack-layout">
      <section className="metric-grid compact-metrics">
        <Metric
          label="فروش‌های ثبت‌شده"
          value={numberFa(summary?.sale_count)}
          note="فاکتور فروش"
          tone="blue"
        />
        <Metric
          label="فروش ناخالص ثبت‌شده"
          value={toman(summary?.net_revenue)}
          note="پس از تخفیف"
          tone="teal"
        />
        <Metric
          label="سود تاریخی"
          value={toman(summary?.historical_profit)}
          note="بهای خرید میانگین موزون"
          tone="violet"
        />
        <Metric
          label="سود جایگزینی"
          value={toman(summary?.replacement_profit)}
          note={`${numberFa(summary?.replacement_priced_sales)} فروش با دادهٔ معتبر`}
          tone="amber"
        />
      </section>
      <section className="panel list-panel">
        <div className="panel-heading compact">
          <div>
            <span className="section-kicker">تاریخچه</span>
            <h2>فاکتورهای فروش</h2>
          </div>
          <button className="button primary small-button" onClick={onCreate}>
            <Plus size={15} /> ثبت فروش
          </button>
        </div>
        {loading ? (
          <LoadingRows />
        ) : sales.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>شناسه</th>
                  <th>کالا</th>
                  <th>مبلغ فروش</th>
                  <th>سود تاریخی</th>
                  <th>سود جایگزینی</th>
                  <th>تاریخ ثبت</th>
                </tr>
              </thead>
              <tbody>
                {sales.map((s) => (
                  <tr key={s.id}>
                    <td>فروش-{numberFa(s.id)}</td>
                    <td>
                      <b>{s.product}</b>
                    </td>
                    <td>{toman(s.net_revenue)}</td>
                    <td
                      className={
                        Number(s.historical_profit) < 0 ? "negative" : ""
                      }
                    >
                      {toman(s.historical_profit)}
                    </td>
                    <td
                      className={
                        s.replacement_profit != null
                          ? Number(s.replacement_profit) < 0
                            ? "negative"
                            : "positive"
                          : ""
                      }
                    >
                      {toman(s.replacement_profit)}
                    </td>
                    <td>
                      {s.created_at
                        ? new Intl.DateTimeFormat("fa-IR", {
                            dateStyle: "medium",
                          }).format(new Date(s.created_at))
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={ShoppingBag}
            title="هنوز فروشی ثبت نشده"
            text={`برای شروع، ${products.length ? "اولین فاکتور فروش را بساز." : "یک کالا ثبت کن، سپس اولین فاکتور فروش را ایجاد کن."}`}
            action="ثبت فروش"
            onClick={onCreate}
          />
        )}
      </section>
    </div>
  );
}

function PurchasesPage({
  products,
  onCreate,
}: {
  products: Product[];
  onCreate: () => void;
}) {
  return (
    <div className="stack-layout">
      <section className="insight-strip purchase-insight">
        <span className="insight-icon">
          <Truck size={16} />
        </span>
        <span>
          <b>ثبت خرید، هزینهٔ جایگزینی را به‌روز می‌کند</b>
          <small>
            میانگین موزون بهای تاریخی نیز به‌صورت خودکار باز‌محاسبه می‌شود.
          </small>
        </span>
        <button onClick={onCreate}>
          ثبت خرید <Plus size={14} />
        </button>
      </section>
      <section className="panel">
        <div className="panel-heading compact">
          <div>
            <span className="section-kicker">تأمین مجدد</span>
            <h2>ثبت فاکتور خرید</h2>
            <p>ورودی موجودی و قیمت خرید را ثبت کن.</p>
          </div>
        </div>
        {products.length ? (
          <EmptyState
            icon={ShoppingCart}
            title="فاکتور خرید جدید"
            text="ثبت خرید، تعداد موجودی و میانگین موزون هزینه را به‌روز می‌کند."
            action="ثبت خرید"
            onClick={onCreate}
          />
        ) : (
          <EmptyState
            icon={Package}
            title="برای ثبت خرید، ابتدا کالا بساز"
            text="هر فاکتور خرید به یک کالای ثبت‌شده متصل است."
          />
        )}
      </section>
    </div>
  );
}

function InventoryPage({
  products,
  productStatus,
  productCount,
  lowStockCount,
  onPurchase,
  movements,
  inventoryValue,
  onPage,
}: {
  products: Product[];
  productStatus: "pending" | "error" | "success";
  productCount?: number;
  lowStockCount?: number;
  onPurchase: (product: Product) => void;
  movements: InventoryMovement[];
  inventoryValue?: string;
  onPage: (p: Page) => void;
}) {
  return (
    <div className="stack-layout">
      <section className="metric-grid compact-metrics">
        <Metric
          label="کالای فعال"
          value={numberFa(productCount)}
          note="ثبت‌شده در فضای کاری"
          tone="blue"
        />
        <Metric
          label="در حد سفارش یا پایین‌تر"
          value={numberFa(lowStockCount)}
          note="در کل فضای کاری"
          tone="amber"
        />
        <Metric
          label="گردش ثبت‌شده"
          value={numberFa(movements.length)}
          note="ورود و خروج قابل ردیابی"
          tone="teal"
        />
        <Metric
          label="ارزش بهای موجودی"
          value={toman(inventoryValue)}
          note="محاسبه‌شده در Backend"
          tone="violet"
        />
      </section>
      <ReorderList products={products} status={productStatus} onPurchase={onPurchase} />
      <section className="panel list-panel">
        <div className="panel-heading compact">
          <div>
            <span className="section-kicker">دفتر گردش</span>
            <h2>آخرین تغییرات موجودی</h2>
          </div>
        </div>
        {movements.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>نوع گردش</th>
                  <th>کالا</th>
                  <th>تغییر تعداد</th>
                  <th>بهای واحد</th>
                  <th>مرجع</th>
                  <th>زمان</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((row) => {
                  const product = products.find((p) => p.id === row.product_id);
                  const kind =
                    row.kind === "purchase"
                      ? "ورود از خرید"
                      : row.kind === "sale"
                        ? "خروج از فروش"
                        : "موجودی اولیه";
                  return (
                    <tr key={String(row.id)}>
                      <td>
                        <span
                          className={`movement-tag ${row.kind === "sale" ? "out" : "in"}`}
                        >
                          {kind}
                        </span>
                      </td>
                      <td>
                        <b>{product?.name ?? "کالای حذف‌شده"}</b>
                      </td>
                      <td
                        className={
                          Number(row.quantity) < 0 ? "negative" : "positive"
                        }
                      >
                        {Number(row.quantity) > 0 ? "+" : ""}
                        {numberFa(Number(row.quantity), 2)}
                      </td>
                      <td>{toman(row.unit_cost)}</td>
                      <td>{row.reference || "—"}</td>
                      <td>
                        {row.created_at
                          ? new Intl.DateTimeFormat("fa-IR", {
                              dateStyle: "short",
                              timeStyle: "short",
                            }).format(new Date(row.created_at))
                          : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={Boxes}
            title="دفتر گردش هنوز خالی است"
            text="ورود کالا با خرید یا فروش، این دفتر را به‌صورت تراکنشی ثبت می‌کند."
            action="دیدن کالاها"
            onClick={() => onPage("products")}
          />
        )}
      </section>
    </div>
  );
}

function ContactsPage({
  kind,
  onCreate,
}: {
  kind: "customer" | "supplier";
  onCreate: () => void;
}) {
  const query = useQuery({
    queryKey: ["contacts", kind],
    queryFn: () => request<Contact[]>(`/api/contacts/${kind}`),
  });
  const [q, setQ] = useState("");
  const filtered = (query.data ?? []).filter(
    (c) => c.name.includes(q) || c.phone.includes(q),
  );
  return (
    <section className="panel list-panel">
      <div className="list-toolbar">
        <div className="search-field">
          <Search size={16} />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="جست‌وجوی نام یا شماره تماس…"
          />
        </div>
        <span className="count-label">
          {numberFa(filtered.length)}{" "}
          {kind === "customer" ? "مشتری" : "تأمین‌کننده"}
        </span>
      </div>
      {query.isLoading ? (
        <LoadingRows />
      ) : filtered.length ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>نام</th>
                <th>شماره تماس</th>
                <th>یادداشت</th>
                <th>وضعیت حساب</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.id}>
                  <td>
                    <span className="product-cell">
                      <span className="product-thumb">{c.name[0]}</span>
                      <b>{c.name}</b>
                    </span>
                  </td>
                  <td>{c.phone || "—"}</td>
                  <td>{c.notes || "—"}</td>
                  <td>
                    <span className="tag neutral">نیازمند ثبت تراکنش</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon={kind === "customer" ? Users : Truck}
          title={
            kind === "customer" ? "مشتری ثبت نشده" : "تأمین‌کننده ثبت نشده"
          }
          text="اطلاعات تماس را ثبت کن تا ارتباطات کسب‌وکارت منظم بماند."
          action={kind === "customer" ? "ثبت مشتری" : "ثبت تأمین‌کننده"}
          onClick={onCreate}
        />
      )}
    </section>
  );
}

function PricingPage({ products }: { products: Product[] }) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const data = [...products].sort(
    (a, b) =>
      (a.replacement_margin_percent == null
        ? Infinity
        : Number(a.replacement_margin_percent)) -
      (b.replacement_margin_percent == null
        ? Infinity
        : Number(b.replacement_margin_percent)),
  );
  const selected = products.find(p => p.id === selectedId) ?? data[0];
  return (
    <div className="stack-layout">
      {selected && <QuoteDesk key={selected.id} product={selected} products={products} select={setSelectedId} />}
      <section className="insight-strip">
        <span className="insight-icon">
          <Gauge size={16} />
        </span>
        <span>
          <b>قیمت پیشنهادی مبتنی بر حاشیهٔ سود</b>
          <small>
            قیمت هدف و ریسک قیمت‌گذاری توسط موتور مالی Backend محاسبه می‌شود.
          </small>
        </span>
        <span className="target-margin-badge">حاشیه هدف: ۱۵٪</span>
      </section>
      <section className="panel list-panel">
        <div className="panel-heading compact">
          <div>
            <span className="section-kicker">تحلیل ریسک</span>
            <h2>مقایسهٔ قیمت فروش با هزینه جایگزینی</h2>
          </div>
        </div>
        {data.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>کالا</th>
                  <th>هزینه تاریخی</th>
                  <th>هزینه جایگزینی</th>
                  <th>قیمت فروش فعلی</th>
                  <th>حاشیه جایگزینی</th>
                  <th>قیمت لازم برای ۱۵٪</th>
                  <th>ریسک</th>
                </tr>
              </thead>
              <tbody>
                {data.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <b>{p.name}</b>
                    </td>
                    <td>{toman(p.cost)}</td>
                    <td>{toman(p.replacement_cost)}</td>
                    <td>{toman(p.sale_price)}</td>
                    <td>
                      {p.replacement_margin_percent == null ? (
                        "—"
                      ) : (
                        <b
                          className={
                            Number(p.replacement_margin_percent) < 0
                              ? "negative"
                              : Number(p.replacement_margin_percent) < 15
                                ? "caution-text"
                                : "positive"
                          }
                        >
                          {numberFa(Number(p.replacement_margin_percent), 1)}٪
                        </b>
                      )}
                    </td>
                    <td>{toman(p.target_price)}</td>
                    <td>
                      <StatusBadge product={p} pricingOnly />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={Gauge}
            title="داده‌ای برای تحلیل نیست"
            text="ابتدا کالا و هزینهٔ جایگزینی آن را ثبت کن."
          />
        )}
      </section>
    </div>
  );
}

function ReportsPage({
  data,
  sales,
  summary,
}: {
  data?: Dashboard;
  sales: SaleResult[];
  summary?: SalesSummary;
}) {
  return (
    <div className="stack-layout">
      <div className="report-note">
        <ShieldCheck size={16} />
        <span>گزارش‌ها بر مبنای داده‌های واردشده ساخته شده‌اند.</span>
      </div>
      <section className="metric-grid compact-metrics">
        <Metric
          label="فروش کل ثبت‌شده"
          value={toman(summary?.net_revenue)}
          note={`${numberFa(summary?.sale_count)} فاکتور`}
          tone="blue"
        />
        <Metric
          label="سود تاریخی"
          value={toman(summary?.historical_profit)}
          note="محاسبه‌شده با Decimal"
          tone="teal"
        />
        <Metric
          label="سود جایگزینی"
          value={toman(summary?.replacement_profit)}
          note={`${numberFa(summary?.replacement_priced_sales)} فروش دارای مبنا`}
          tone="amber"
        />
        <Metric
          label="ارزش موجودی فعلی"
          value={toman(data?.inventory_value)}
          note={`${numberFa(data?.product_count)} قلم کالا`}
          tone="violet"
        />
      </section>
      <section className="panel list-panel">
        <div className="panel-heading compact">
          <div>
            <span className="section-kicker">دادهٔ خام گزارش</span>
            <h2>عملکرد هر فروش</h2>
          </div>
          <button
            className="button secondary small-button"
            onClick={() => exportCsv(sales)}
          >
            <FileSpreadsheet size={15} /> خروجی CSV
          </button>
        </div>
        {sales.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>کالا</th>
                  <th>درآمد خالص</th>
                  <th>سود تاریخی</th>
                  <th>سود جایگزینی</th>
                </tr>
              </thead>
              <tbody>
                {sales.map((s) => (
                  <tr key={s.id}>
                    <td>{s.product}</td>
                    <td>{toman(s.net_revenue)}</td>
                    <td>{toman(s.historical_profit)}</td>
                    <td>{toman(s.replacement_profit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={BarChart3}
            title="گزارش فروش موجود نیست"
            text="پس از ثبت فروش، گزارش عملکرد در این صفحه ظاهر می‌شود."
          />
        )}
      </section>
    </div>
  );
}

type ChatMessage = { role: "user" | "assistant"; content: string; sources?: string[] };

export function assistantHistory(messages: ChatMessage[]) {
  return messages.slice(-12).map(({ role, content }) => ({
    role,
    content: Array.from(content).slice(0, 4000).join(""),
  }));
}

function AssistantPage() {
  const status = useQuery({
    queryKey: ["assistant-status"],
    queryFn: () =>
      request<{
        available: boolean;
        configured: boolean;
        message: string;
        model: string | null;
      }>("/api/assistant/status"),
  });
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: (text: string) =>
      request<{ answer: string; sources: string[]; model: string }>(
        "/api/assistant/chat",
        {
          method: "POST",
          body: JSON.stringify({
            message: text,
            history: assistantHistory(messages),
          }),
        },
      ),
    onSuccess: (reply, text) => {
      setMessages((current) => [
        ...current,
        { role: "user", content: text },
        { role: "assistant", content: reply.answer, sources: reply.sources },
      ]);
      setQuestion("");
      setError("");
    },
    onError: (err) => setError((err as Error).message),
  });
  const ask = (text: string) => {
    if (!status.data?.available || mutation.isPending) return;
    setError("");
    mutation.mutate(text);
  };
  const suggestions = [
    "سود تاریخی و جایگزینی چه تفاوتی دارند؟",
    "کدام کالاها برای قیمت‌گذاری ریسک دارند؟",
    "برای حاشیه سود ۱۵٪ چه قیمتی مناسب است؟",
  ];
  return (
    <div className="assistant-layout">
      <section className="assistant-intro">
        <div className="assistant-orbit">
          <Sparkles size={24} />
        </div>
        <span className="section-kicker">همراه تصمیم‌گیری</span>
        <h2>
          سؤالت را بپرس.
          <br />
          <em>با تکیه بر واقعیت.</em>
        </h2>
        <p>
          پاسخ‌ها با ابزارهای مالی محدود و داده‌های همین فضای کاری تهیه می‌شوند.
          محاسبات مالی در Backend انجام می‌شود.
        </p>
        <div
          className={`provider-status ${status.data?.available ? "connected" : ""}`}
        >
          <span />
          <b>{status.data?.message ?? "در حال بررسی وضعیت اتصال…"}</b>
        </div>
      </section>
      <section className="panel chat-panel">
        <div className="chat-head">
          <span className="chat-avatar">
            <Sparkles size={17} />
          </span>
          <span>
            <b>دستیار حاشیه‌بان</b>
            <small>منبع داده در پاسخ مشخص می‌شود</small>
          </span>
          <span className="offline-chip">
            {status.data?.available
              ? `OpenAI · ${status.data.model}`
              : "بدون اتصال AI"}
          </span>
        </div>
        <div className="chat-body">
          <div className="assistant-message">
            <div className="assistant-message-avatar">
              <Sparkles size={15} />
            </div>
            <div>
              <small>دستیار حاشیه‌بان</small>
              <p>{status.data?.message ?? "در حال بررسی وضعیت سرویس…"} </p>
            </div>
          </div>
          {messages.map((message, index) =>
            message.role === "user" ? (
              <div className="user-message" key={index}>
                {message.content}
              </div>
            ) : (
              <div className="assistant-message" key={index}>
                <div className="assistant-message-avatar">
                  <Sparkles size={15} />
                </div>
                <div>
                  <small>
                    پاسخ دستیار ·{" "}
                    {message.sources?.join("، ") || "دادهٔ فضای کاری"}
                  </small>
                  <p>{message.content}</p>
                </div>
              </div>
            ),
          )}
          {mutation.isPending && (
            <div className="assistant-message">
              <div className="assistant-message-avatar">
                <Sparkles size={15} />
              </div>
              <div>
                <small>دستیار</small>
                <p>در حال بررسی داده‌های کسب‌وکار…</p>
              </div>
            </div>
          )}
          {error && <div className="inline-error">{error}</div>}
          <div className="suggestions">
            <small>پیشنهاد برای شروع</small>
            {suggestions.map((q) => (
              <button
                disabled={!status.data?.available || mutation.isPending}
                onClick={() => ask(q)}
                key={q}
              >
                {q}
                <ArrowLeft size={13} />
              </button>
            ))}
          </div>
        </div>
        <form
          className="chat-input"
          onSubmit={(e) => {
            e.preventDefault();
            if (question.trim()) ask(question.trim());
          }}
        >
          <input
            value={question}
            maxLength={2000}
            disabled={!status.data?.available || mutation.isPending}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={
              status.data?.available
                ? "سؤالت را دربارهٔ کسب‌وکارت بنویس…"
                : "برای ارسال پرسش، کلید API را تنظیم کن"
            }
          />
          <button
            type="submit"
            disabled={
              !question.trim() || !status.data?.available || mutation.isPending
            }
          >
            <ArrowUpLeft size={17} />
          </button>
        </form>
      </section>
    </div>
  );
}

function FinancePage({ data }: { data?: Dashboard }) {
  return (
    <div className="stack-layout">
      <section className="metric-grid compact-metrics">
        <Metric
          label="فروش ثبت‌شده"
          value={toman(data?.sales_total)}
          note="درآمد خالص فاکتورهای فروش"
          tone="blue"
        />
        <Metric
          label="مطالبات باز"
          value="نامشخص"
          note="هنوز حساب دریافت ثبت نشده"
          tone="amber"
        />
        <Metric
          label="بدهی تأمین‌کنندگان"
          value="نامشخص"
          note="هنوز حساب پرداخت ثبت نشده"
          tone="violet"
        />
        <Metric
          label="جریان نقدی خالص"
          value="نامشخص"
          note="دریافت/پرداخت ثبت نشده"
          tone="teal"
        />
      </section>
      <div className="report-note">
        <CircleHelp size={17} />
        <span>
          فروش‌های اعتباری و دفتر دریافت/پرداخت در این نسخه موجود نیستند؛
          بنابراین ماندهٔ مطالبات، بدهی و پیش‌بینی نقدینگی نمایش داده نمی‌شود.
          این مقادیر عمداً به‌عنوان صفر یا دادهٔ واقعی جا زده نشده‌اند.
        </span>
      </div>
      <section className="panel">
        <div className="panel-heading compact">
          <div>
            <span className="section-kicker">مبنای مالی</span>
            <h2>وضعیت اطلاعات ثبت‌شده</h2>
          </div>
        </div>
        <div className="finance-summary">
          <div>
            <span>فاکتورهای فروش</span>
            <b>{numberFa(data?.sale_count)}</b>
          </div>
          <div>
            <span>ارزش بهای موجودی</span>
            <b>{toman(data?.inventory_value)}</b>
          </div>
          <div>
            <span>هزینه جایگزینی معتبر در فروش</span>
            <b>{numberFa(data?.replacement_priced_sales)}</b>
          </div>
        </div>
      </section>
    </div>
  );
}

function SettingsPage({
  profile,
  healthLabel,
  healthClass,
}: {
  profile?: Profile;
  healthLabel: string;
  healthClass: string;
}) {
  const assistant = useQuery({
    queryKey: ["assistant-status"],
    queryFn: () =>
      request<{ available: boolean; configured: boolean; message: string }>(
        "/api/assistant/status",
      ),
  });
  return (
    <div className="settings-grid">
      <section className="panel settings-card">
        <div className="settings-icon">
          <BriefcaseBusiness size={18} />
        </div>
        <span className="section-kicker">فضای کاری</span>
        <h2>اطلاعات کسب‌وکار</h2>
        <div className="settings-row">
          <span>نام کسب‌وکار</span>
          <b>{profile?.business_name || "—"}</b>
        </div>
        <div className="settings-row">
          <span>ایمیل مدیر</span>
          <b>{profile?.email ?? "—"}</b>
        </div>
        <div className="settings-row">
          <span>نقش</span>
          <b>{profile?.role === "Owner" ? "مالک" : (profile?.role ?? "—")}</b>
        </div>
        <div className="settings-row">
          <span>پلن اشتراک</span>
          <b>شروع · فعال</b>
        </div>
      </section>
      <section className="panel settings-card">
        <div className="settings-icon teal-icon">
          <ShieldCheck size={18} />
        </div>
        <span className="section-kicker">امنیت و اتصال</span>
        <h2>وضعیت سرویس‌ها</h2>
        <div className="settings-row">
          <span>API و پایگاه داده</span>
          <b className={healthClass}>{healthLabel}</b>
        </div>
        <div className="settings-row">
          <span>دستیار هوشمند</span>
          <b>
            {assistant.data?.configured
              ? "متصل به OpenAI"
              : "غیرفعال · نیازمند کلید API"}
          </b>
        </div>
        <div className="settings-row">
          <span>واحد پول</span>
          <b>تومان</b>
        </div>
      </section>
    </div>
  );
}

function EntryModal({
  type,
  purchaseProduct,
  products,
  onClose,
  onSuccess,
}: {
  type: "product" | "sale" | "purchase" | "customer" | "supplier";
  purchaseProduct?: Product;
  products: Product[];
  onClose: () => void;
  onSuccess: (s: string) => void;
}) {
  const isContact = type === "customer" || type === "supplier";
  const [form, setForm] = useState<Record<string, string>>({
    category: "عمومی",
    unit: "عدد",
    quantity: "0",
    min_quantity: "0",
    cost: "0",
    sale_price: "0",
    discount: "0",
    ...(purchaseProduct && { product_id: String(purchaseProduct.id), unit_cost: purchaseProduct.cost, quantity: "" }),
  });
  const [error, setError] = useState("");
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async () => {
      if (type === "product")
        return request("/api/products", {
          method: "POST",
          body: JSON.stringify({
            ...form,
            replacement_cost: form.replacement_cost || null,
          }),
        });
      if (type === "sale")
        return request("/api/sales", {
          method: "POST",
          body: JSON.stringify({
            product_id: Number(form.product_id),
            quantity: form.quantity,
            sale_price: form.sale_price,
            discount: form.discount || "0",
          }),
        });
      if (type === "purchase")
        return request("/api/purchases", {
          method: "POST",
          body: JSON.stringify({
            product_id: Number(form.product_id),
            quantity: form.quantity,
            unit_cost: form.unit_cost,
            supplier: form.supplier || "",
          }),
        });
      return request(`/api/contacts/${type}`, {
        method: "POST",
        body: JSON.stringify({
          name: form.name,
          phone: form.phone || "",
          notes: form.notes || "",
        }),
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["contacts"] });
      onSuccess(
        type === "product"
          ? "کالا ثبت شد"
          : type === "sale"
            ? "فروش ثبت شد و سود محاسبه شد"
            : type === "purchase"
              ? "خرید ثبت و میانگین موزون به‌روز شد"
              : "اطلاعات با موفقیت ثبت شد",
      );
    },
    onError: (e) => setError((e as Error).message),
  });
  const set = (key: string, value: string) =>
    setForm((f) => ({ ...f, [key]: value }));
  const title = (
    {
      product: "ثبت کالای جدید",
      sale: "ثبت فاکتور فروش",
      purchase: "ثبت فاکتور خرید",
      customer: "ثبت مشتری جدید",
      supplier: "ثبت تأمین‌کننده",
    } as const
  )[type];
  const input = (
    key: string,
    label: string,
    opts: { type?: string; required?: boolean; placeholder?: string } = {},
  ) => (
    <label>
      {label}
      <input
        type={opts.type ?? "text"}
        required={opts.required}
        placeholder={opts.placeholder ?? ""}
        value={form[key] ?? ""}
        onChange={(e) => set(key, e.target.value)}
      />
    </label>
  );
  const selectProduct = () => (
    <label>
      کالا
      <select
        required
        value={form.product_id ?? ""}
        onChange={(e) => {
          const p = products.find((x) => x.id === Number(e.target.value));
          setForm((f) => ({
            ...f,
            product_id: e.target.value,
            sale_price: String(p?.sale_price ?? ""),
            unit_cost: String(p?.cost ?? ""),
          }));
        }}
      >
        <option value="">انتخاب کالا…</option>
        {products.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name} · موجودی {numberFa(Number(p.quantity))}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section className="modal-card" dir="rtl">
        <div className="modal-head">
          <div>
            <span className="section-kicker">حاشیه‌بان</span>
            <h2>{title}</h2>
            <p>
              {type === "sale"
                ? "سود تاریخی و جایگزینی خودکار محاسبه می‌شود."
                : type === "purchase"
                  ? "ورود موجودی و میانگین موزون به‌روز می‌شود."
                  : "اطلاعات را با دقت وارد کن."}
            </p>
          </div>
          <button className="icon-button" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setError("");
            mutation.mutate();
          }}
          className="modal-form"
        >
          {type === "product" && (
            <>
              {input("name", "نام کالا", {
                required: true,
                placeholder: "مثلاً کابل افشان ۲٫۵",
              })}
              {input("sku", "شناسه یا SKU", { placeholder: "اختیاری" })}
              <div className="form-two">
                {input("category", "دسته‌بندی")}
                {input("unit", "واحد اندازه‌گیری")}
              </div>
              <div className="form-two">
                {input("quantity", "موجودی اولیه", { type: "number" })}
                {input("min_quantity", "حد سفارش مجدد", { type: "number" })}
              </div>
              <div className="form-two">
                {input("cost", "بهای تاریخی (تومان)", { type: "number" })}
                {input("replacement_cost", "هزینه جایگزینی (تومان)", {
                  type: "number",
                  placeholder: "نامشخص",
                })}
              </div>
              {input("sale_price", "قیمت فروش (تومان)", { type: "number" })}
            </>
          )}
          {type === "sale" && (
            <>
              {selectProduct()}
              <div className="form-two">
                {input("quantity", "تعداد", { type: "number", required: true })}
                {input("sale_price", "قیمت هر واحد (تومان)", {
                  type: "number",
                  required: true,
                })}
              </div>
              {input("discount", "تخفیف (تومان)", { type: "number" })}
              <div className="form-hint">
                <Activity size={15} /> سود با بهای تاریخی و هزینهٔ جایگزینی
                جداگانه محاسبه می‌شود.
              </div>
            </>
          )}
          {type === "purchase" && (
            <>
              {selectProduct()}
              <div className="form-two">
                {input("quantity", "تعداد خرید", {
                  type: "number",
                  required: true,
                })}
                {input("unit_cost", "قیمت خرید واحد (تومان)", {
                  type: "number",
                  required: true,
                })}
              </div>
              {input("supplier", "نام تأمین‌کننده", { placeholder: "اختیاری" })}
              <div className="form-hint">
                <Truck size={15} /> هزینهٔ میانگین موزون و موجودی به‌روز
                می‌شوند.
              </div>
            </>
          )}
          {isContact && (
            <>
              {input("name", "نام / عنوان", {
                required: true,
                placeholder:
                  type === "customer" ? "نام مشتری یا شرکت" : "نام تأمین‌کننده",
              })}
              {input("phone", "شماره تماس", {
                type: "tel",
                placeholder: "۰۹۱۲…",
              })}
              <label>
                یادداشت
                <textarea
                  value={form.notes ?? ""}
                  onChange={(e) => set("notes", e.target.value)}
                  rows={3}
                  placeholder="توضیحات اختیاری"
                />
              </label>
              <div className="form-hint">
                <Users size={15} /> مانده‌حساب پس از فعال‌سازی ثبت فاکتورهای
                اعتباری محاسبه می‌شود.
              </div>
            </>
          )}
          {error && <div className="inline-error">{error}</div>}
          <div className="modal-actions">
            <button
              type="button"
              className="button secondary"
              onClick={onClose}
            >
              انصراف
            </button>
            <button className="button primary" disabled={mutation.isPending}>
              {mutation.isPending ? "در حال ثبت…" : "ثبت اطلاعات"}
              <ArrowLeft size={15} />
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function Metric({
  label,
  value,
  note,
  tone,
}: {
  label: string;
  value: string;
  note: string;
  tone: string;
}) {
  return (
    <article className={`metric-card metric-${tone}`}>
      <div className="metric-top">
        <span>{label}</span>
        <i>
          <Activity size={17} />
        </i>
      </div>
      <strong className="metric-value">{value}</strong>
      <div className="metric-bottom">
        <span className="metric-change">
          <span className="mini-trend">
            <ArrowUpRight size={12} />
          </span>
          {note}
        </span>
      </div>
    </article>
  );
}
function StatusBadge({ product, pricingOnly = false }: { product: Product; pricingOnly?: boolean }) {
  if (!pricingOnly && Number(product.quantity) <= Number(product.min_quantity))
    return (
      <span className="tag danger">
        <i />
        کم‌موجود
      </span>
    );
  if (product.pricing_status === "insufficient_data")
    return (
      <span className="tag neutral">
        <i />
        داده ناکافی
      </span>
    );
  if (product.pricing_status === "critical")
    return (
      <span className="tag danger">
        <i />
        زیان جایگزینی
      </span>
    );
  if (product.pricing_status === "warning")
    return (
      <span className="tag warning">
        <i />
        حاشیه کم
      </span>
    );
  return (
    <span className="tag success">
      <i />
      مناسب
    </span>
  );
}
function EmptyState({
  icon: Icon,
  title,
  text,
  action,
  onClick,
}: {
  icon: typeof Package;
  title: string;
  text: string;
  action?: string;
  onClick?: () => void;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon size={22} />
      </span>
      <b>{title}</b>
      <span>{text}</span>
      {action && (
        <button className="button secondary small-button" onClick={onClick}>
          <Plus size={15} />
          {action}
        </button>
      )}
    </div>
  );
}
function LoadingRows() {
  return (
    <div className="loading-list">
      {[1, 2, 3, 4].map((i) => (
        <div key={i}>
          <span className="skeleton" />
          <span className="skeleton" />
          <span className="skeleton" />
        </div>
      ))}
    </div>
  );
}
function exportCsv(rows: unknown[]) {
  if (!rows.length) return;
  const cell = (value: unknown) => {
    let text = String(value ?? "");
    if (
      /^[\s\u0000-\u001f]*[=+@]/.test(text) ||
      /^[\s\u0000-\u001f]*-\d/.test(text)
    )
      text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
  };
  const csv =
    "\ufeff" +
    [
      Object.keys(rows[0] as object)
        .map(cell)
        .join(","),
      ...rows.map((row) =>
        Object.values(row as object)
          .map(cell)
          .join(","),
      ),
    ].join("\n");
  const url = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "marginos-report.csv";
  a.click();
  URL.revokeObjectURL(url);
}

export default App;
