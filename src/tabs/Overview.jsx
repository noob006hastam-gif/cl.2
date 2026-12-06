import { money } from '../lib/format';
import { Empty, Num, Stat } from '../components/ui';
import { OrderRow } from '../components/OrderCard';
import ReconCard from '../components/ReconCard';

export default function Overview({
  stats, rec, partial, settlementCount, periodOrders, onAddOrder, onEditOrder, onOpenTab, onFocusSettlement, onAddSettlement,
}) {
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
        <span className="hero-label">جمع کرایه</span>
        <strong className="hero-value"><Num>{money(stats.fare)}</Num><small>تومان</small></strong>
        <div className="hero-sub">
          <span><b>{stats.count}</b> سفارش</span>
          <span>کارکرد خالص <b><Num>{money(stats.net)}</Num></b></span>
        </div>
        <p className="hero-note">کارکرد = کرایه − کمیسیون ۲۰٪ ({money(stats.commission)})</p>
      </section>

      <ReconCard stats={stats} rec={rec} partial={partial} settlementCount={settlementCount}
        onFocusSettlement={onFocusSettlement} onAddSettlement={onAddSettlement} onOpenAccounts={() => onOpenTab('accounts')} />

      <section className="stats" aria-label="جمع‌های دیگر">
        <Stat label="فاکتور فروشگاه‌ها" value={money(stats.invoices)} />
        <Stat label="پوز دفتر" value={money(stats.pos)} />
        <Stat label="خرید شخصی مشتری" value={money(stats.personalPurchase)} />
        <Stat label="کمیسیون ۲۰٪" value={money(stats.commission)} />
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
