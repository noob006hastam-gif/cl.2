import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../supabase';
import { friendlyError } from './format';

const PAGE = 1000;       // سقف پیش‌فرض ردیف در هر درخواست Supabase
const MAX_ROWS = 100000; // محافظ در برابر حلقهٔ بی‌پایان
const DELETE_CHUNK = 80; // آدرس درخواست برای شناسه‌های زیاد از حد طولانی نشود

/**
 * همهٔ ردیف‌ها را صفحه‌به‌صفحه می‌خواند.
 * باگ قدیمی: limit(2000) در عمل فقط ۱۰۰۰ ردیف می‌آورد و سفارش‌های قدیمی‌تر بی‌صدا حذف می‌شدند.
 */
async function fetchAll(makeQuery) {
  const rows = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await makeQuery().range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < PAGE) break;
  }
  return rows;
}

async function run(action, fallback) {
  try {
    const { error } = await action();
    if (error) throw error;
    return { ok: true };
  } catch (err) {
    return { ok: false, error: friendlyError(err, fallback) };
  }
}

export function useLedger(user) {
  const [data, setData] = useState({ orders: [], expenses: [], settlements: [] });
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const requestId = useRef(0);
  const uid = user.id;

  const reload = useCallback(async () => {
    const id = ++requestId.current;
    setRefreshing(true);
    setLoadError('');
    try {
      const [orders, expenses, settlements] = await Promise.all([
        fetchAll(() => supabase.from('orders').select('*').eq('user_id', uid)
          .order('order_date', { ascending: false })
          .order('order_time', { ascending: false, nullsFirst: false })
          .order('id')),
        fetchAll(() => supabase.from('motorcycle_expenses').select('*').eq('user_id', uid)
          .order('expense_date', { ascending: false }).order('id')),
        fetchAll(() => supabase.from('settlements').select('*').eq('user_id', uid)
          .order('period_end', { ascending: false }).order('id')),
      ]);
      if (id !== requestId.current) return; // پاسخ کهنه (درخواست جدیدتری فرستاده شده)
      setData({ orders, expenses, settlements });
      setStatus('ready');
    } catch (err) {
      if (id !== requestId.current) return;
      setLoadError(friendlyError(err, 'بارگذاری اطلاعات ناموفق بود.'));
      setStatus((current) => (current === 'ready' ? 'ready' : 'error'));
    } finally {
      if (id === requestId.current) setRefreshing(false);
    }
  }, [uid]);

  useEffect(() => { reload(); }, [reload]);

  const mutate = useCallback(async (action, fallback) => {
    const result = await run(action, fallback);
    if (result.ok) await reload();
    return result;
  }, [reload]);

  const saveOrder = (payload, editingId) => mutate(
    () => (editingId
      ? supabase.from('orders').update(payload).eq('id', editingId).eq('user_id', uid)
      : supabase.from('orders').insert({ ...payload, user_id: uid })),
    'ذخیره سفارش انجام نشد.',
  );

  const importOrders = (rows) => mutate(
    () => supabase.from('orders').insert(rows.map((row) => ({ ...row, user_id: uid }))),
    'ثبت گروهی سفارش‌ها انجام نشد.',
  );

  const deleteOrders = async (ids) => {
    for (let i = 0; i < ids.length; i += DELETE_CHUNK) {
      const chunk = ids.slice(i, i + DELETE_CHUNK);
      const result = await run(
        () => supabase.from('orders').delete().eq('user_id', uid).in('id', chunk),
        'حذف سفارش انجام نشد.',
      );
      if (!result.ok) { await reload(); return result; }
    }
    await reload();
    return { ok: true };
  };

  const saveExpense = (payload, editingId) => mutate(
    () => (editingId
      ? supabase.from('motorcycle_expenses').update(payload).eq('id', editingId).eq('user_id', uid)
      : supabase.from('motorcycle_expenses').insert({ ...payload, user_id: uid })),
    'ذخیره هزینه انجام نشد.',
  );

  const deleteExpense = (id) => mutate(
    () => supabase.from('motorcycle_expenses').delete().eq('id', id).eq('user_id', uid),
    'حذف هزینه انجام نشد.',
  );

  const saveSettlement = (payload, editingId) => mutate(
    () => (editingId
      ? supabase.from('settlements').update(payload).eq('id', editingId).eq('user_id', uid)
      : supabase.from('settlements').insert({ ...payload, user_id: uid })),
    'ذخیره تسویه انجام نشد.',
  );

  const deleteSettlement = (id) => mutate(
    () => supabase.from('settlements').delete().eq('id', id).eq('user_id', uid),
    'حذف تسویه انجام نشد.',
  );

  return {
    ...data, status, refreshing, loadError, reload,
    saveOrder, importOrders, deleteOrders, saveExpense, deleteExpense, saveSettlement, deleteSettlement,
  };
}
