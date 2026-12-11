import React, { useEffect, useState } from 'react';
import { Activity, Cpu, Sparkles, Target, TrendingUp } from 'lucide-react';
import type { ForecastAnalyticsDto } from '@dream-erp/api-contracts';
import type { ErpApiClient } from '../api/erpClient';

interface Props {
  api: ErpApiClient;
  isReadOnly?: boolean;
  onSendToAi: (command: string) => void;
}

const fmtInr = (paise: string | number) =>
  `₹${(Number(paise || 0) / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;

export const AnalyticsForecastView: React.FC<Props> = ({
  api,
  isReadOnly = false,
  onSendToAi,
}) => {
  const [data, setData] = useState<ForecastAnalyticsDto | null>(null);
  const [revTargetInr, setRevTargetInr] = useState('250000');
  const [marginTargetPct, setMarginTargetPct] = useState('22');
  const [opexCapInr, setOpexCapInr] = useState('60000');
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    const res = await api.getForecastAnalytics();
    setData(res);
    setRevTargetInr(String(Math.round(Number(res.targets.monthlyRevenueTargetPaise) / 100)));
    setMarginTargetPct(String(res.targets.grossMarginTargetPct));
    setOpexCapInr(String(Math.round(Number(res.targets.maxOperatingExpensePaise) / 100)));
  };

  useEffect(() => {
    void load();
  }, [api]);

  const handleSaveTargets = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.updateBusinessTargets({
      monthlyRevenueTargetPaise: String(Math.round(Number(revTargetInr || 0) * 100)),
      grossMarginTargetPct: Number(marginTargetPct || 22),
      maxOperatingExpensePaise: String(Math.round(Number(opexCapInr || 0) * 100)),
    });
    setMsg('Business targets saved & forecast updated.');
    setTimeout(() => setMsg(null), 2500);
    await load();
  };

  if (!data) {
    return (
      <div className="erp-panel" style={{ padding: '1.5rem' }}>
        <span className="muted">Computing predictive models & EOQ inventory forecasts...</span>
      </div>
    );
  }

  // SVG Chart geometry
  const W = 680;
  const H = 220;
  const PAD_L = 58;
  const PAD_R = 20;
  const PAD_T = 18;
  const PAD_B = 30;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const valsInr = data.series.flatMap((p) => [
    Number(p.forecastRevenuePaise) / 100,
    Number(p.targetRevenuePaise) / 100,
    p.actualRevenuePaise ? Number(p.actualRevenuePaise) / 100 : 0,
  ]);
  const maxY = Math.max(10000, ...valsInr) * 1.12;
  const xAt = (i: number) => PAD_L + (i / Math.max(1, data.series.length - 1)) * plotW;
  const yAt = (valInr: number) => PAD_T + plotH - (valInr / maxY) * plotH;

  const forecastPoints = data.series
    .map((p, i) => `${xAt(i).toFixed(1)},${yAt(Number(p.forecastRevenuePaise) / 100).toFixed(1)}`)
    .join(' ');

  const actualPoints = data.series
    .map((p, i) =>
      p.actualRevenuePaise
        ? `${xAt(i).toFixed(1)},${yAt(Number(p.actualRevenuePaise) / 100).toFixed(1)}`
        : null,
    )
    .filter(Boolean)
    .join(' ');

  const targetY = yAt(Number(data.targets.monthlyRevenueTargetPaise) / 100);
  const revPctOfTarget =
    Number(data.targets.monthlyRevenueTargetPaise) > 0
      ? Math.min(
          100,
          Math.round(
            (Number(data.currentMonthRevenuePaise) / Number(data.targets.monthlyRevenueTargetPaise)) * 100,
          ),
        )
      : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="erp-panel">
        <div className="erp-panel-header" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <h1 className="erp-panel-title" style={{ fontSize: '1.08rem' }}>
              Business Forecast & Monthly Targets
            </h1>
            <p className="muted" style={{ fontSize: '0.84rem', margin: '0.2rem 0 0' }}>
              See where your sales, cash, and stock are headed — set monthly goals and spot what to reorder.
            </p>
          </div>
          {msg && <span className="badge badge-ok">{msg}</span>}
        </div>
      </div>

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.85rem' }}>
        <div className="erp-panel" style={{ padding: '1rem 1.15rem' }}>
          <div className="muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Expected Next 30 Days</div>
          <div style={{ fontSize: '1.45rem', fontWeight: 700, color: 'var(--ink-1)', margin: '0.2rem 0' }}>
            {fmtInr(data.projectedNext30DaysPaise)}
          </div>
          <div style={{ fontSize: '0.76rem', color: '#047857', fontWeight: 600 }}>
            {data.regressionSlopePctPerMonth >= 0 ? '+' : ''}
            {data.regressionSlopePctPerMonth}% monthly growth trend
          </div>
        </div>
        <div className="erp-panel" style={{ padding: '1rem 1.15rem' }}>
          <div className="muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Next 3 Months Sales</div>
          <div style={{ fontSize: '1.45rem', fontWeight: 700, color: 'var(--ink-1)', margin: '0.2rem 0' }}>
            {fmtInr(data.projectedNext90DaysPaise)}
          </div>
          <div className="muted" style={{ fontSize: '0.76rem' }}>
            Includes {fmtInr(data.weightedPipelinePaise)} likely deals
          </div>
        </div>
        <div className="erp-panel" style={{ padding: '1rem 1.15rem' }}>
          <div className="muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Actual Gross Margin</div>
          <div style={{ fontSize: '1.45rem', fontWeight: 700, color: 'var(--ink-1)', margin: '0.2rem 0' }}>
            {data.actualGrossMarginPct.toFixed(1)}%
          </div>
          <div className="muted" style={{ fontSize: '0.76rem' }}>
            Goal: {data.targets.grossMarginTargetPct}%
          </div>
        </div>
        <div className="erp-panel" style={{ padding: '1rem 1.15rem' }}>
          <div className="muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Cash Backup Days</div>
          <div style={{ fontSize: '1.45rem', fontWeight: 700, color: 'var(--ink-1)', margin: '0.2rem 0' }}>
            {data.cashRunwayDays} days
          </div>
          <div className="muted" style={{ fontSize: '0.76rem' }}>At current monthly expenses</div>
        </div>
      </div>

      {/* Chart + Target Setter */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(320px, 1.8fr) minmax(260px, 1fr)', gap: '1rem' }}>
        <section className="erp-panel" style={{ padding: '1.1rem 1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: 8 }}>
            <h2 className="erp-panel-title">
              <TrendingUp size={16} /> Sales Trend, Expected Growth & Monthly Goal
            </h2>
            <div style={{ display: 'flex', gap: 12, fontSize: '0.75rem', color: 'var(--ink-2)' }}>
              <span><strong style={{ color: '#2563eb' }}>━━</strong> Past Sales</span>
              <span><strong style={{ color: '#059669' }}>┈</strong> Expected Sales</span>
              <span><strong style={{ color: '#d97706' }}>┈</strong> Monthly Goal</span>
            </div>
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = PAD_T + plotH * (1 - t);
              const labelVal = Math.round((maxY * t) / 1000);
              return (
                <g key={t}>
                  <line x1={PAD_L} y1={y} x2={W - PAD_R} y2={y} stroke="#f4f4f5" strokeWidth="1" />
                  <text x={PAD_L - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#71717a">
                    ₹{labelVal}k
                  </text>
                </g>
              );
            })}

            {/* Target horizontal line */}
            <line
              x1={PAD_L}
              y1={targetY}
              x2={W - PAD_R}
              y2={targetY}
              stroke="#d97706"
              strokeWidth="1.5"
              strokeDasharray="5 4"
            />

            {/* Forecast line */}
            <polyline
              fill="none"
              stroke="#059669"
              strokeWidth="2.5"
              strokeDasharray="6 4"
              points={forecastPoints}
            />

            {/* Actuals line */}
            {actualPoints && (
              <polyline fill="none" stroke="#2563eb" strokeWidth="3" points={actualPoints} />
            )}

            {/* Data points & X labels */}
            {data.series.map((p, i) => {
              const x = xAt(i);
              const fy = yAt(Number(p.forecastRevenuePaise) / 100);
              const ay = p.actualRevenuePaise ? yAt(Number(p.actualRevenuePaise) / 100) : null;
              return (
                <g key={p.label}>
                  <circle cx={x} cy={fy} r="3.5" fill="#059669" />
                  {ay !== null && <circle cx={x} cy={ay} r="4.5" fill="#2563eb" />}
                  <text x={x} y={H - 8} textAnchor="middle" fontSize="10.5" fill="#52525b">
                    {p.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </section>

        <section className="erp-panel" style={{ padding: '1.1rem 1.25rem' }}>
          <h2 className="erp-panel-title" style={{ marginBottom: '0.75rem' }}>
            <Target size={16} /> Business Targets & Variance
          </h2>
          <div style={{ marginBottom: '0.85rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: 4 }}>
              <span>Current Month vs Target</span>
              <strong>{revPctOfTarget}%</strong>
            </div>
            <div style={{ height: 8, background: '#f4f4f5', borderRadius: 99, overflow: 'hidden' }}>
              <div style={{ width: `${revPctOfTarget}%`, height: '100%', background: '#2563eb' }} />
            </div>
          </div>
          <form onSubmit={handleSaveTargets} style={{ display: 'grid', gap: 10 }}>
            <div className="field">
              <label>Monthly Revenue Target (₹)</label>
              <input
                className="erp-input mono"
                type="number"
                disabled={isReadOnly}
                value={revTargetInr}
                onChange={(e) => setRevTargetInr(e.target.value)}
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div className="field">
                <label>Gross Margin (%)</label>
                <input
                  className="erp-input mono"
                  type="number"
                  disabled={isReadOnly}
                  value={marginTargetPct}
                  onChange={(e) => setMarginTargetPct(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Max OpEx (₹)</label>
                <input
                  className="erp-input mono"
                  type="number"
                  disabled={isReadOnly}
                  value={opexCapInr}
                  onChange={(e) => setOpexCapInr(e.target.value)}
                />
              </div>
            </div>
            {!isReadOnly && (
              <button type="submit" className="erp-btn erp-btn-primary">
                Save Targets & Recalculate
              </button>
            )}
          </form>
        </section>
      </div>

      {/* Smart Recommendations */}
      <section className="erp-panel" style={{ padding: '1.1rem 1.25rem' }}>
        <h2 className="erp-panel-title" style={{ marginBottom: '0.75rem' }}>
          <Cpu size={16} /> Smart Business Recommendations
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.85rem' }}>
          {data.recommendations.map((rec) => (
            <div
              key={rec.id}
              style={{
                border: '1px solid var(--border-silver)',
                borderRadius: 14,
                padding: '0.95rem 1.05rem',
                background: '#fafafa',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span className="badge">{rec.modelName}</span>
                <span className="mono" style={{ fontSize: '0.74rem', fontWeight: 700, color: '#047857' }}>
                  Recommended
                </span>
              </div>
              <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--ink-1)' }}>{rec.title}</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', lineHeight: 1.45 }}>{rec.rationale}</div>
              <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#6b21a8' }}>{rec.expectedImpactText}</div>
              {!isReadOnly && (
                <div style={{ marginTop: 4 }}>
                  <button
                    type="button"
                    className="erp-btn erp-btn-sm"
                    onClick={() => onSendToAi(rec.suggestedCommand)}
                  >
                    <Sparkles size={13} /> Prepare with Assistant
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Stock Health & Reorder */}
      <section className="erp-panel" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="erp-panel-header">
          <h2 className="erp-panel-title">
            <Activity size={16} /> Stock Health & What to Reorder
          </h2>
        </div>
        <table className="erp-table">
          <thead>
            <tr>
              <th>Priority</th>
              <th>SKU / Product</th>
              <th className="num">On Hand</th>
              <th className="num">Daily Sales</th>
              <th className="num">Days Left</th>
              <th className="num">Suggested Reorder</th>
              <th>Stock Status</th>
              <th>Quick Action</th>
            </tr>
          </thead>
          <tbody>
            {data.inventoryForecast.map((row) => (
              <tr key={row.itemId}>
                <td>
                  <span className="badge" style={{ fontWeight: 700 }}>
                    {row.abcClass === 'A' ? 'Top Seller' : row.abcClass === 'B' ? 'Steady' : 'Low Volume'}
                  </span>
                </td>
                <td>
                  <div style={{ fontWeight: 600 }}>{row.itemName}</div>
                  <div className="muted mono" style={{ fontSize: '0.74rem' }}>{row.sku}</div>
                </td>
                <td className="num mono">{row.qtyOnHand}</td>
                <td className="num mono">{row.avgDailyDemand}/day</td>
                <td className="num mono">{row.daysOfStockLeft}d</td>
                <td className="num mono"><strong>{row.recommendedEoqQty}</strong></td>
                <td>
                  <span
                    className="badge"
                    style={{
                      background:
                        row.stockoutRisk === 'HIGH'
                          ? '#fee2e2'
                          : row.stockoutRisk === 'MEDIUM'
                            ? '#fef3c7'
                            : '#dcfce7',
                      color:
                        row.stockoutRisk === 'HIGH'
                          ? '#991b1b'
                          : row.stockoutRisk === 'MEDIUM'
                            ? '#92400e'
                            : '#166534',
                    }}
                  >
                    {row.stockoutRisk === 'HIGH' ? 'Low Stock' : row.stockoutRisk === 'MEDIUM' ? 'Order Soon' : 'Healthy'}
                  </span>
                </td>
                <td>
                  {!isReadOnly && (
                    <button
                      type="button"
                      className="erp-btn erp-btn-sm"
                      onClick={() => onSendToAi(`Reorder ${row.recommendedEoqQty} ${row.itemName}`)}
                    >
                      <Sparkles size={12} /> Draft Reorder
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
};
