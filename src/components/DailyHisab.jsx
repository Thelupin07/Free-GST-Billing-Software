import React, { useMemo, useState } from 'react';

const toNum = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};

const todayStr = () => new Date().toISOString().slice(0, 10);

export default function DailyHisab({
  invoices = [],
  purchases = [],
  expenses = [],
  products = [],
  accounts = [],
}) {
  const [selectedDate, setSelectedDate] = useState(todayStr());
  const [openingCash, setOpeningCash] = useState(0);
  const [openingBank, setOpeningBank] = useState(0);

  // Product cost lookup by name or id
  const productCostMap = useMemo(() => {
    const map = {};
    (products || []).forEach((p) => {
      const cost = toNum(p.purchasePrice ?? p.cost ?? p.buyingPrice ?? 0);
      if (p.id) map[p.id] = cost;
      if (p.name) map[p.name.trim().toLowerCase()] = cost;
    });
    return map;
  }, [products]);

  const data = useMemo(() => {
    const matchDate = (item) => {
      const d = (item.date || item.invoiceDate || item.createdAt || '').slice(0, 10);
      return d === selectedDate;
    };

    const todaysInvoices = (invoices || []).filter(matchDate);
    const todaysPurchases = (purchases || []).filter(matchDate);
    const todaysExpenses = (expenses || []).filter(matchDate);

    // Invoice-wise calculation
    let totalSales = 0;
    let totalCOGS = 0;
    let cashSales = 0;

    const invoiceRows = todaysInvoices.map((inv, idx) => {
      const saleAmt = toNum(inv.total ?? inv.grandTotal ?? inv.amount ?? 0);
      let invCost = 0;

      if (Array.isArray(inv.items) && inv.items.length > 0) {
        inv.items.forEach((line) => {
          const qty = toNum(line.qty ?? line.quantity ?? 1);
          const unitCost =
            toNum(line.purchasePrice ?? line.cost) ||
            productCostMap[line.productId] ||
            productCostMap[(line.name || line.description || '').trim().toLowerCase()] ||
            0;
          invCost += qty * unitCost;
        });
      }

      const profit = saleAmt - invCost;
      totalSales += saleAmt;
      totalCOGS += invCost;

      const mode = (inv.paymentMode || inv.mode || inv.paymentMethod || '').toLowerCase();
      if (mode.includes('cash') || !mode) {
        cashSales += saleAmt;
      }

      return {
        id: inv.id || inv.invoiceNo || idx,
        invoiceNo: inv.invoiceNo || inv.number || `INV-${idx + 1}`,
        party: inv.clientName || inv.partyName || inv.customer || 'Walk-in',
        mode: inv.paymentMode || inv.mode || 'Cash',
        saleAmt,
        invCost,
        profit,
      };
    });

    const totalPurchase = todaysPurchases.reduce(
      (sum, p) => sum + toNum(p.total ?? p.grandTotal ?? p.amount ?? 0),
      0
    );
    const cashPurchase = todaysPurchases.reduce((sum, p) => {
      const mode = (p.paymentMode || p.mode || '').toLowerCase();
      return sum + (mode.includes('cash') || !mode ? toNum(p.total ?? p.grandTotal ?? p.amount ?? 0) : 0);
    }, 0);

    const totalExpenses = todaysExpenses.reduce(
      (sum, e) => sum + toNum(e.amount ?? e.total ?? 0),
      0
    );
    const cashExpenses = todaysExpenses.reduce((sum, e) => {
      const mode = (e.paymentMode || e.mode || '').toLowerCase();
      return sum + (mode.includes('cash') || !mode ? toNum(e.amount ?? e.total ?? 0) : 0);
    }, 0);

    const openCash = toNum(openingCash);
    const openBank = toNum(openingBank);
    const totalOpeningBalance = openCash + openBank;

    const grossProfit = totalSales - totalCOGS;
    const netProfit = grossProfit - totalExpenses;

    const closingCashInHand = openCash + cashSales - cashPurchase - cashExpenses;
    const closingBalance = totalOpeningBalance + netProfit;

    return {
      openCash,
      openBank,
      totalOpeningBalance,
      totalPurchase,
      totalSales,
      totalExpenses,
      grossProfit,
      netProfit,
      closingCashInHand,
      closingBalance,
      invoiceRows,
    };
  }, [invoices, purchases, expenses, productCostMap, selectedDate, openingCash, openingBank]);

  const fmt = (n) => `₹${toNum(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return (
    <div style={{ padding: '16px', maxWidth: '1100px', margin: '0 auto', fontFamily: 'sans-serif' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
        <h2 style={{ margin: 0 }}>Daily Hisab & Profit</h2>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <label>
            Tarikh:{' '}
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              style={{ padding: '6px' }}
            />
          </label>
          <label>
            Opening Cash (₹):{' '}
            <input
              type="number"
              value={openingCash}
              onChange={(e) => setOpeningCash(e.target.value)}
              style={{ width: '100px', padding: '6px' }}
            />
          </label>
          <label>
            Opening Bank (₹):{' '}
            <input
              type="number"
              value={openingBank}
              onChange={(e) => setOpeningBank(e.target.value)}
              style={{ width: '100px', padding: '6px' }}
            />
          </label>
        </div>
      </div>

      {/* Summary Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', marginBottom: '20px' }}>
        <Card title="Opening Balance (Cash + Bank)" value={fmt(data.totalOpeningBalance)} color="#2563eb" />
        <Card title="Cash in Hand (Opening + Cash Flow)" value={fmt(data.closingCashInHand)} color="#0891b2" />
        <Card title="Ajker Purchase (Maal Kina)" value={fmt(data.totalPurchase)} color="#d97706" />
        <Card title="Ajker Sales (Maal Becha)" value={fmt(data.totalSales)} color="#059669" />
        <Card title="Ajker Expenses (Khoroch)" value={fmt(data.totalExpenses)} color="#dc2626" />
        <Card title="Gross Profit (Sales - Cost)" value={fmt(data.grossProfit)} color="#16a34a" />
        <Card title="Net Profit (Gross - Expenses)" value={fmt(data.netProfit)} color={data.netProfit >= 0 ? '#15803d' : '#b91c1c'} />
        <Card title="Closing Balance (Opening + Net Profit)" value={fmt(data.closingBalance)} color="#4f46e5" />
      </div>

      {/* Invoice-wise Profit Table */}
      <h3>Invoice-wise Profit Hisab ({selectedDate})</h3>
      <div style={{ overflowX: 'auto', border: '1px solid #e5e7eb', borderRadius: '8px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead style={{ background: '#f3f4f6' }}>
            <tr>
              <th style={th}>Invoice No</th>
              <th style={th}>Party</th>
              <th style={th}>Mode</th>
              <th style={th}>Sale Amount</th>
              <th style={th}>Cost (Kena Daam)</th>
              <th style={th}>Profit</th>
            </tr>
          </thead>
          <tbody>
            {data.invoiceRows.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ padding: '16px', textAlign: 'center', color: '#6b7280' }}>
                  Ei tarikhe kono invoice pawa jayni.
                </td>
              </tr>
            ) : (
              data.invoiceRows.map((row) => (
                <tr key={row.id} style={{ borderTop: '1px solid #e5e7eb' }}>
                  <td style={td}>{row.invoiceNo}</td>
                  <td style={td}>{row.party}</td>
                  <td style={td}>{row.mode}</td>
                  <td style={td}>{fmt(row.saleAmt)}</td>
                  <td style={td}>{fmt(row.invCost)}</td>
                  <td style={{ ...td, fontWeight: 600, color: row.profit >= 0 ? '#15803d' : '#b91c1c' }}>
                    {fmt(row.profit)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot style={{ background: '#f9fafb', fontWeight: 700, borderTop: '2px solid #d1d5db' }}>
            <tr>
              <td colSpan={3} style={td}>TOTAL ({data.invoiceRows.length} Invoices)</td>
              <td style={td}>{fmt(data.totalSales)}</td>
              <td style={td}>{fmt(data.totalSales - data.grossProfit)}</td>
              <td style={{ ...td, color: data.grossProfit >= 0 ? '#15803d' : '#b91c1c' }}>
                {fmt(data.grossProfit)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

function Card({ title, value, color }) {
  return (
    <div style={{ border: '1px solid #e5e7eb', borderLeft: `4px solid ${color}`, borderRadius: '8px', padding: '12px', background: '#fff' }}>
      <div style={{ fontSize: '12px', color: '#4b5563', marginBottom: '4px' }}>{title}</div>
      <div style={{ fontSize: '18px', fontWeight: 700, color: '#111827' }}>{value}</div>
    </div>
  );
}

const th = { padding: '10px 12px', fontSize: '13px', fontWeight: 600 };
const td = { padding: '10px 12px', fontSize: '13px' };