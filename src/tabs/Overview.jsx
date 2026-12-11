import { money, pctLabel } from '../lib/format';
import { useSettings } from '../lib/settings';
import { Empty, Num, Sparkline, Stat } from '../components/ui';
import { OrderRow } from '../components/OrderCard';
import ReconCard from '../components/ReconCard';

export default function Overview({
  stats, rec, partial, settlementCount, periodOrders, trend, onAddOrder, onEditOrder, onOpenTab, onFocusSettlement, onAddSettlement,
}) {
  const { settings } = useSettings();
  const pct = pctLabel(settings.commissionRate);
  if (periodOrders.length === 0) {
    return (
      <Empty
        icon="orders"
        title="در این بازه سفارشی ثبت نشده"
        text="بازهٔ دیگری را انتخاب کن، یا سفارش جدید ثبت کن."
        action={<button type="button" className="btn btn-primary" onClick={onAddOrder}>ثبت سفارش</button>}
      />
    );
  }
  const recent = periodOrders.slice(0, 5);

  return (
    <div className="stack">
      <section className="hero">
        <div className="hero-top">
          <span className="hero-label">جمع کرایه</span>
          <span className="hero-count"><b>{stats.count}</b> سفارش</span>
        </div>
        <div className="hero-main">
          <strong className="hero-value"><Num>{money(stats.fare)}</Num><small>تومان</small></strong>
          <Sparkline data={trend} />
        </div>
        <div className="hero-split">
          <div><span>کارکرد خالص</span><b><Num>{money(stats.net)}</Num></b></div>
          <div><span>کمیسیون {pct}</span><b><Num>{money(stats.commission)}</Num></b></div>
        </div>
      </section>

      <ReconCard stats={stats} rec={rec} partial={partial} settlementCount={settlementCount}
        onFocusSettlement={onFocusSettlement} onAddSettlement={onAddSettlement} onOpenAccounts={() => onOpenTab('accounts')} />

      <section className="stats" aria-label="جمع‌های دیگر">
        <Stat label="فاکتور فروشگاه‌ها" value={money(stats.invoices)} />
        <Stat label="پوز دفتر" value={money(stats.pos)} />
        <Stat label="خرید شخصی مشتری" value={money(stats.personalPurchase)} />
        <Stat label={`کمیسیون ${pct}`} value={money(stats.commission)} />
      </section>

      <section className="card">
        <header className="card-head">
          <h2>آخرین سفارش‌های این بازه</h2>
          <button type="button" className="link-btn" onClick={() => onOpenTab('orders')}>همه</button>
        </header>
        <div className="order-rows">
          {recent.map((o) => <OrderRow key={o.id} order={o} onOpen={onEditOrder} />)}
        </div>
      </section>
    </div>
  );
}
