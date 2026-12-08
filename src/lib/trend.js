// روند کرایهٔ ۷ روز اخیر برای نمودار کوچک داشبورد (فقط نمایشی؛ در هیچ محاسبهٔ مالی نقش ندارد).
import { computeStats } from './calc';
import { addDays, todayIso } from './jalali';

export function weekTrend(orders, today = todayIso()) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const byDate = new Map(days.map((d) => [d, []]));
  for (const order of orders) byDate.get(order.order_date)?.push(order);
  return days.map((date) => ({ date, fare: computeStats(byDate.get(date)).fare }));
}
