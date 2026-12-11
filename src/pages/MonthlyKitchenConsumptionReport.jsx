import React, { useState, useEffect, useRef } from 'react';
import api from '../services/api';
import html2pdf from 'html2pdf.js';

const MonthlyKitchenConsumptionReport = () => {
    const [reportData, setReportData] = useState([]);
    const [loading, setLoading] = useState(true);
    const [exporting, setExporting] = useState(false);
    const [error, setError] = useState(null);
    const [isExportingSpecialEventPdf, setIsExportingSpecialEventPdf] = useState(false);
    const [specialEventPdfError, setSpecialEventPdfError] = useState('');

    // Filters
    const [monthsCount, setMonthsCount] = useState('1');
    const [startMonth, setStartMonth] = useState(new Date().toISOString().slice(0, 7));
    const [selectedItem, setSelectedItem] = useState('');
    const [itemSearch, setItemSearch] = useState('');
    const [isItemDropdownOpen, setIsItemDropdownOpen] = useState(false);
    const [isSpecialEventPreviewOpen, setIsSpecialEventPreviewOpen] = useState(false);
    const [monthColumns, setMonthColumns] = useState([]);
    const itemFilterRef = useRef(null);
    const specialEventPdfContentRef = useRef(null);
    const specialEventDialogRef = useRef(null);
    const specialEventScrollRef = useRef(null);

    useEffect(() => {
        fetchReport();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [monthsCount, startMonth]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (itemFilterRef.current && !itemFilterRef.current.contains(event.target)) {
                setIsItemDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
        if (!isSpecialEventPreviewOpen) return;
        const handleEscape = (event) => {
            if (event.key === 'Escape' && !isExportingSpecialEventPdf) {
                setIsSpecialEventPreviewOpen(false);
            }
        };
        document.addEventListener('keydown', handleEscape);
        return () => document.removeEventListener('keydown', handleEscape);
    }, [isSpecialEventPreviewOpen, isExportingSpecialEventPdf]);

    const fetchReport = async () => {
        setLoading(true);
        setError(null);
        try {
            // Generate all month columns in the range
            const cols = [];
            const [year, month] = startMonth.split('-').map(Number);
            const count = parseInt(monthsCount);
            
            let date = new Date(year, month - 1);
            for (let i = 0; i < count; i++) {
                const y = date.getFullYear();
                const m = date.getMonth() + 1;
                cols.push(`${y}-${String(m).padStart(2, '0')}`);
                date.setMonth(date.getMonth() - 1);
            }
            setMonthColumns(cols.sort());

            const params = {
                months_count: monthsCount,
                start_month: startMonth
            };
            const data = await api.getMonthlyKitchenConsumptions(params);
            setReportData(data);
            setSelectedItem(currentItem => (
                data.some(row => row.item_name === currentItem) ? currentItem : ''
            ));
        } catch (err) {
            console.error("Failed to fetch monthly report:", err);
            setError("Failed to load monthly kitchen consumption data.");
        } finally {
            setLoading(false);
        }
    };

    const handleExport = async () => {
        setExporting(true);
        try {
            const params = {
                months_count: monthsCount,
                start_month: startMonth
            };
            const blob = await api.exportMonthlyKitchenConsumptionsExcel(params);
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `Monthly_Kitchen_Consumption_${new Date().toISOString().split('T')[0]}.xlsx`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
        } catch (err) {
            console.error("Export failed:", err);
            alert("Failed to export Excel file.");
        } finally {
            setExporting(false);
        }
    };

    const handleSpecialEventPdfDownload = async () => {
        const element = specialEventPdfContentRef.current;
        if (!element) {
            setSpecialEventPdfError('The event report is not ready to download.');
            return;
        }

        const dialog = specialEventDialogRef.current;
        const scrollContainer = specialEventScrollRef.current;
        const originalWidth = element.style.width;
        const originalMaxWidth = element.style.maxWidth;
        const originalDialogMaxHeight = dialog?.style.maxHeight;
        const originalDialogOverflow = dialog?.style.overflow;
        const originalScrollMaxHeight = scrollContainer?.style.maxHeight;
        const originalScrollOverflow = scrollContainer?.style.overflow;

        setIsExportingSpecialEventPdf(true);
        setSpecialEventPdfError('');
        element.style.width = '190mm';
        element.style.maxWidth = 'none';
        if (dialog) {
            dialog.style.maxHeight = 'none';
            dialog.style.overflow = 'visible';
        }
        if (scrollContainer) {
            scrollContainer.style.maxHeight = 'none';
            scrollContainer.style.overflow = 'visible';
        }

        try {
            const latestMonth = monthColumns[monthColumns.length - 1] || startMonth;
            await html2pdf().set({
                margin: [10, 10, 12, 10],
                filename: `Special_Event_Expenditure_${latestMonth}.pdf`,
                image: { type: 'jpeg', quality: 0.98 },
                html2canvas: {
                    scale: 2,
                    useCORS: true,
                    backgroundColor: '#ffffff',
                    windowWidth: 1024,
                    scrollY: 0,
                    scrollX: 0
                },
                jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
                pagebreak: { mode: ['css', 'legacy'], avoid: ['.special-event-pdf-row'] }
            }).from(element).save();
        } catch (downloadError) {
            console.error('Failed to download Special Event expenditure PDF:', downloadError);
            setSpecialEventPdfError('PDF download failed. Please try again.');
        } finally {
            element.style.width = originalWidth;
            element.style.maxWidth = originalMaxWidth;
            if (dialog) {
                dialog.style.maxHeight = originalDialogMaxHeight;
                dialog.style.overflow = originalDialogOverflow;
            }
            if (scrollContainer) {
                scrollContainer.style.maxHeight = originalScrollMaxHeight;
                scrollContainer.style.overflow = originalScrollOverflow;
            }
            setIsExportingSpecialEventPdf(false);
        }
    };

    const formatMonthName = (monthKey) => {
        const [year, month] = monthKey.split('-');
        const date = new Date(year, parseInt(month) - 1);
        return date.toLocaleString('default', { month: 'long', year: 'numeric' });
    };

    const formatCurrency = (amount) => `₹${Number(amount || 0).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })}`;

    const availableItems = [...new Set(
        reportData
            .map(row => row.item_name)
            .filter(itemName => typeof itemName === 'string' && itemName.trim())
    )].sort((a, b) => a.localeCompare(b));
    const normalizedSearch = itemSearch.trim().toLowerCase();
    const filteredItemOptions = availableItems.filter(itemName =>
        itemName.toLowerCase().includes(normalizedSearch)
    );
    const filteredReportData = selectedItem
        ? reportData.filter(d => d.item_name === selectedItem)
        : reportData;

    // Grouping by Item for the pivot table
    const itemPivotData = filteredReportData.reduce((acc, curr) => {
        if (!acc[curr.item_name]) {
            acc[curr.item_name] = {
                name: curr.item_name,
                unit: curr.unit,
                months: {},
                itemTotalCost: 0,
                itemTotalConsumed: 0
            };
        }
        acc[curr.item_name].months[curr.month] = {
            total_cost: curr.total_cost,
            net_consumed: curr.net_consumed,
            expense_per_person: curr.expense_per_person,
            total_people: curr.total_people
        };
        acc[curr.item_name].itemTotalCost += curr.total_cost;
        acc[curr.item_name].itemTotalConsumed += curr.net_consumed;
        return acc;
    }, {});

    const sortedItems = Object.values(itemPivotData).sort((a, b) => b.itemTotalCost - a.itemTotalCost);
    // Use the calculated monthColumns instead of deriving from data
    const sortedMonths = monthColumns;

    // Calculate Column Totals (Monthly Totals) from full reportData so Period Summary & People counts stay unchanged
    const monthTotals = sortedMonths.reduce((acc, month) => {
        const monthRows = reportData.filter(d => d.month === month);
        acc[month] = {
            total_cost: monthRows.reduce((sum, r) => sum + r.total_cost, 0),
            total_people: monthRows.length > 0 ? monthRows[0].total_people : 0
        };
        return acc;
    }, {});

    const purchaseTypeTotals = reportData.reduce((totals, row) => {
        totals.regular += Number(row.regular_purchase_cost || 0);
        totals.specialEvent += Number(row.special_event_cost || 0);
        totals.unclassified += Number(row.unclassified_cost || 0);
        return totals;
    }, { regular: 0, specialEvent: 0, unclassified: 0 });

    const purchaseTypeStats = [
        {
            label: 'Regular Purchase Expenditure',
            value: purchaseTypeTotals.regular,
            icon: '🧾',
            color: '#3498db'
        },
        {
            key: 'specialEvent',
            label: 'Special Event Expenditure',
            value: purchaseTypeTotals.specialEvent,
            icon: '🎉',
            color: '#9b59b6'
        },
        ...(purchaseTypeTotals.unclassified > 0 ? [{
            label: 'Unclassified Expenditure',
            value: purchaseTypeTotals.unclassified,
            icon: '❔',
            color: '#95a5a6'
        }] : [])
    ];

    const specialEventDetails = reportData
        .flatMap(row => (row.special_event_details || []).map(detail => ({
            ...detail,
            item_id: row.item_id,
            item_name: row.item_name,
            month: row.month,
            unit: row.unit
        })))
        .sort((a, b) => (
            b.month.localeCompare(a.month)
            || a.item_name.localeCompare(b.item_name)
            || a.event_name.localeCompare(b.event_name)
        ));
    const reportPeriodLabel = sortedMonths.length === 1
        ? formatMonthName(sortedMonths[0])
        : sortedMonths.length > 1
            ? `${formatMonthName(sortedMonths[0])} - ${formatMonthName(sortedMonths[sortedMonths.length - 1])}`
            : 'Selected period';

    // Filtered column totals for the displayed table rows
    const displayedMonthTotals = sortedMonths.reduce((acc, month) => {
        const monthRows = filteredReportData.filter(d => d.month === month);
        const totalPeople = monthTotals[month]?.total_people || 0;
        acc[month] = {
            total_cost: monthRows.reduce((sum, r) => sum + r.total_cost, 0),
            total_people: totalPeople
        };
        return acc;
    }, {});

    return (
        <div className="main-container animate-fade-in">
            <header className="welcome-header">
                <h1>
                    <span>📊</span>
                    Monthly Kitchen Consumption Report
                </h1>
                <p>Item-wise analytical view of monthly consumption and expenditure trends.</p>
            </header>

            {/* Filter Bar */}
            <div className="glass responsive-grid grid-min-180" style={{ padding: '2rem', marginBottom: '2.5rem' }}>
                <div className="form-group-stack">
                    <label>PERIOD</label>
                    <select
                        className="glass-input"
                        value={monthsCount}
                        onChange={(e) => setMonthsCount(e.target.value)}
                    >
                        <option value="1">1 Month</option>
                        <option value="3">3 Months</option>
                        <option value="6">6 Months</option>
                        <option value="12">12 Months</option>
                    </select>
                </div>

                <div className="form-group-stack">
                    <label>START MONTH</label>
                    <input
                        type="month"
                        className="glass-input"
                        value={startMonth}
                        onChange={(e) => setStartMonth(e.target.value)}
                    />
                </div>

                <div className="form-group-stack item-filter-control" ref={itemFilterRef}>
                    <label id="monthly-item-filter-label">ITEM NAME</label>
                    <button
                        type="button"
                        className="glass-input item-filter-trigger"
                        aria-labelledby="monthly-item-filter-label"
                        aria-haspopup="listbox"
                        aria-expanded={isItemDropdownOpen}
                        aria-controls="monthly-item-filter-options"
                        disabled={loading || availableItems.length === 0}
                        onClick={() => {
                            setItemSearch('');
                            setIsItemDropdownOpen(open => !open);
                        }}
                    >
                        <span>{selectedItem || 'All items'}</span>
                        <span aria-hidden="true">{isItemDropdownOpen ? '▴' : '▾'}</span>
                    </button>
                    {isItemDropdownOpen && (
                        <div className="item-filter-menu">
                            <input
                                type="search"
                                className="glass-input item-filter-search"
                                placeholder="Search item names..."
                                aria-label="Search item names"
                                autoFocus
                                value={itemSearch}
                                onChange={event => setItemSearch(event.target.value)}
                                onKeyDown={event => {
                                    if (event.key === 'Escape') {
                                        setIsItemDropdownOpen(false);
                                        itemFilterRef.current
                                            ?.querySelector('.item-filter-trigger')
                                            ?.focus();
                                    }
                                }}
                            />
                            <div
                                id="monthly-item-filter-options"
                                className="item-filter-options"
                                role="listbox"
                                aria-label="Item names"
                            >
                                <button
                                    type="button"
                                    className="item-filter-option"
                                    role="option"
                                    aria-selected={!selectedItem}
                                    onClick={() => {
                                        setSelectedItem('');
                                        setItemSearch('');
                                        setIsItemDropdownOpen(false);
                                    }}
                                >
                                    All items
                                </button>
                                {filteredItemOptions.map(itemName => (
                                    <button
                                        key={itemName}
                                        type="button"
                                        className="item-filter-option"
                                        role="option"
                                        aria-selected={selectedItem === itemName}
                                        onClick={() => {
                                            setSelectedItem(itemName);
                                            setItemSearch('');
                                            setIsItemDropdownOpen(false);
                                        }}
                                    >
                                        {itemName}
                                    </button>
                                ))}
                                {filteredItemOptions.length === 0 && (
                                    <div className="item-filter-empty" role="status">
                                        No items match this search.
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                <div className="grid-action-align" style={{ gridColumn: '1 / -1' }}>
                    <div className="mobile-stack-buttons" style={{ justifyContent: 'flex-end' }}>
                        <button
                            onClick={fetchReport}
                            disabled={loading}
                            className="action-btn"
                        >
                            <span className={loading ? 'animate-spin' : ''} style={{ display: 'inline-block', marginRight: '8px' }}>🔄</span>
                            {loading ? 'Refreshing...' : 'Refresh Data'}
                        </button>

                        <button
                            onClick={handleExport}
                            disabled={exporting || reportData.length === 0}
                            className="action-btn"
                            style={{ background: 'var(--status-success-text-vibrant)' }}
                        >
                            <span style={{ marginRight: '8px' }}>📥</span>
                            {exporting ? 'Exporting...' : 'Export Excel'}
                        </button>
                    </div>
                </div>
            </div>

            {error && (
                <div className="glass error-alert animate-fade-in" style={{ padding: '1.5rem', marginBottom: '2rem', borderLeft: '6px solid var(--status-error-text-vibrant)' }}>
                    <span className="icon">⚠️</span> {error}
                </div>
            )}

            {/* Summary Cards */}
            {!loading && reportData.length > 0 && (
                <>
                    <div className="responsive-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', marginBottom: '1rem' }}>
                        {purchaseTypeStats.map((stat, idx) => {
                            const contents = (
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <div>
                                        <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '0.5rem' }}>{stat.label}</div>
                                        <div style={{ fontSize: '1.8rem', fontWeight: 800 }}>₹{stat.value.toLocaleString(undefined, { maximumFractionDigits: 2 })}</div>
                                        {stat.key === 'specialEvent' && (
                                            <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '0.4rem' }}>Click to view item details</div>
                                        )}
                                    </div>
                                    <span style={{ fontSize: '2.5rem', opacity: 0.8 }}>{stat.icon}</span>
                                </div>
                            );
                            const cardStyle = {
                                padding: '1.5rem',
                                borderRadius: '20px',
                                borderLeft: `5px solid ${stat.color}`,
                                animationDelay: `${idx * 0.1}s`
                            };

                            return stat.key === 'specialEvent' ? (
                                <button
                                    key={stat.key}
                                    type="button"
                                    className="glass animate-fade-in"
                                    aria-haspopup="dialog"
                                    aria-label={`View ${stat.label} details`}
                                    onClick={() => {
                                        setSpecialEventPdfError('');
                                        setIsSpecialEventPreviewOpen(true);
                                    }}
                                    style={{
                                        ...cardStyle,
                                        width: '100%',
                                        color: 'var(--text-main)',
                                        font: 'inherit',
                                        textAlign: 'left',
                                        cursor: 'pointer',
                                        appearance: 'none'
                                    }}
                                >
                                    {contents}
                                </button>
                            ) : (
                                <div key={stat.label} className="glass animate-fade-in" style={cardStyle}>
                                    {contents}
                                </div>
                            );
                        })}
                    </div>
                    <div className="responsive-grid grid-3" style={{ marginBottom: '2.5rem' }}>
                        {[
                            {
                                label: 'Total Period Expenditure',
                                value: `₹${reportData.reduce((acc, curr) => acc + parseFloat(curr.total_cost || 0), 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
                                icon: '💰',
                                color: '#2ecc71'
                            },
                            {
                                label: 'Total Production Count',
                                value: Object.values(monthTotals).reduce((acc, curr) => acc + curr.total_people, 0).toLocaleString(),
                                icon: '👥',
                                color: '#3498db'
                            },
                            {
                                label: 'Overall Period Avg / Production',
                                value: (() => {
                                    const totalCost = reportData.reduce((acc, curr) => acc + parseFloat(curr.total_cost || 0), 0);
                                    const totalPeople = Object.values(monthTotals).reduce((acc, curr) => acc + curr.total_people, 0);
                                    return `₹${(totalPeople > 0 ? totalCost / totalPeople : 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
                                })(),
                                icon: '📉',
                                color: '#e67e22'
                            }
                        ].map((stat, idx) => (
                            <div key={idx} className="glass animate-fade-in" style={{ padding: '1.5rem', borderRadius: '20px', borderLeft: `5px solid ${stat.color}`, animationDelay: `${idx * 0.1}s` }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <div>
                                        <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '0.5rem' }}>{stat.label}</div>
                                        <div style={{ fontSize: '1.8rem', fontWeight: 800 }}>{stat.value}</div>
                                    </div>
                                    <span style={{ fontSize: '2.5rem', opacity: 0.8 }}>{stat.icon}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                </>
            )}

            {isSpecialEventPreviewOpen && (
                <div
                    className="modal-overlay animate-fade-in"
                    onClick={() => {
                        if (!isExportingSpecialEventPdf) setIsSpecialEventPreviewOpen(false);
                    }}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(2, 6, 23, 0.88)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 3000,
                        backdropFilter: 'blur(10px)',
                        padding: '1rem'
                    }}
                >
                    <div
                        ref={specialEventDialogRef}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="special-event-preview-title"
                        onClick={event => event.stopPropagation()}
                        style={{
                            width: '100%',
                            maxWidth: '1000px',
                            maxHeight: '90vh',
                            background: '#f1f5f9',
                            color: '#0f172a',
                            border: '1px solid #cbd5e1',
                            borderRadius: '20px',
                            boxShadow: '0 24px 80px rgba(0, 0, 0, 0.45)',
                            display: 'flex',
                            flexDirection: 'column',
                            overflow: 'hidden',
                            fontFamily: 'Inter, Arial, sans-serif'
                        }}
                    >
                        <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '1rem',
                            padding: '1.25rem 1.5rem',
                            color: '#ffffff',
                            background: 'linear-gradient(120deg, #172554, #312e81)'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                <span style={{ fontSize: '2rem' }} aria-hidden="true">🎉</span>
                                <div>
                                    <h2 id="special-event-preview-title" style={{ margin: 0, fontSize: '1.35rem' }}>Special Event Items</h2>
                                    <p style={{ margin: '0.3rem 0 0', color: '#cbd5e1', fontSize: '0.9rem' }}>
                                        Review allocated items and download the report.
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                aria-label="Close special event details"
                                disabled={isExportingSpecialEventPdf}
                                autoFocus
                                onClick={() => setIsSpecialEventPreviewOpen(false)}
                                style={{
                                    width: '40px',
                                    height: '40px',
                                    border: '1px solid rgba(255,255,255,0.25)',
                                    borderRadius: '12px',
                                    background: 'rgba(255,255,255,0.1)',
                                    color: '#ffffff',
                                    fontSize: '1.2rem',
                                    cursor: 'pointer'
                                }}
                            >
                                ✕
                            </button>
                        </div>

                        <div
                            ref={specialEventScrollRef}
                            style={{ overflowY: 'auto', flex: 1, minHeight: 0, padding: '1rem' }}
                        >
                            <div
                                ref={specialEventPdfContentRef}
                                style={{
                                    width: '100%',
                                    maxWidth: '820px',
                                    boxSizing: 'border-box',
                                    margin: '0 auto',
                                    padding: '1.5rem',
                                    borderRadius: '16px',
                                    background: '#ffffff',
                                    color: '#0f172a',
                                    fontFamily: 'Arial, sans-serif'
                                }}
                            >
                                <div style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'flex-start',
                                    gap: '1rem',
                                    paddingBottom: '1.25rem',
                                    borderBottom: '2px solid #e2e8f0'
                                }}>
                                    <div>
                                        <div style={{ color: '#4f46e5', fontSize: '0.72rem', fontWeight: 800, letterSpacing: '1.5px', textTransform: 'uppercase' }}>
                                            Food Tracker Expense Report
                                        </div>
                                        <h3 style={{ margin: '0.4rem 0', fontSize: '1.45rem' }}>Special Event Expenditure</h3>
                                        <div style={{ color: '#64748b', fontSize: '0.9rem' }}>Period: {reportPeriodLabel}</div>
                                    </div>
                                    <div style={{
                                        minWidth: '180px',
                                        padding: '0.8rem 1rem',
                                        borderRadius: '12px',
                                        background: '#eef2ff',
                                        color: '#312e81',
                                        textAlign: 'right'
                                    }}>
                                        <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase' }}>Special Event Total</div>
                                        <div style={{ marginTop: '0.25rem', fontSize: '1.3rem', fontWeight: 800 }}>
                                            {formatCurrency(purchaseTypeTotals.specialEvent)}
                                        </div>
                                    </div>
                                </div>

                                <div style={{ display: 'grid', gap: '0.8rem', paddingTop: '1.25rem' }}>
                                    {specialEventDetails.length === 0 ? (
                                        <div style={{
                                            padding: '2rem',
                                            border: '1px dashed #cbd5e1',
                                            borderRadius: '12px',
                                            color: '#64748b',
                                            textAlign: 'center'
                                        }}>
                                            No special event items are available for this period.
                                        </div>
                                    ) : specialEventDetails.map((detail, idx) => (
                                        <article
                                            key={`${detail.month}-${detail.item_id}-${detail.purchase_reference}-${idx}`}
                                            className="special-event-pdf-row"
                                            style={{
                                                padding: '1rem 1.1rem',
                                                border: '1px solid #e2e8f0',
                                                borderRadius: '14px',
                                                background: '#ffffff',
                                                breakInside: 'avoid',
                                                pageBreakInside: 'avoid'
                                            }}
                                        >
                                            <div style={{
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                alignItems: 'flex-start',
                                                gap: '1rem'
                                            }}>
                                                <div style={{ minWidth: 0 }}>
                                                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
                                                        <span style={{
                                                            padding: '0.25rem 0.6rem',
                                                            borderRadius: '999px',
                                                            background: '#eef2ff',
                                                            color: '#4338ca',
                                                            fontSize: '0.72rem',
                                                            fontWeight: 700
                                                        }}>
                                                            {formatMonthName(detail.month)}
                                                        </span>
                                                        <span style={{ color: '#64748b', fontSize: '0.75rem' }}>SPECIAL EVENT</span>
                                                    </div>
                                                    <h4 style={{ margin: '0.55rem 0 0.2rem', fontSize: '1.05rem' }}>{detail.item_name}</h4>
                                                    <div style={{ color: '#475569', fontSize: '0.9rem' }}>{detail.event_name}</div>
                                                </div>
                                                <div style={{ minWidth: '130px', textAlign: 'right' }}>
                                                    <div style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase' }}>Allocated Cost</div>
                                                    <div style={{ marginTop: '0.2rem', color: '#312e81', fontSize: '1.1rem', fontWeight: 800 }}>
                                                        {formatCurrency(detail.amount)}
                                                    </div>
                                                </div>
                                            </div>

                                            <div style={{
                                                display: 'grid',
                                                gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
                                                gap: '0.8rem',
                                                marginTop: '0.9rem',
                                                paddingTop: '0.8rem',
                                                borderTop: '1px solid #f1f5f9'
                                            }}>
                                                {[
                                                    { label: 'Vendor', value: detail.vendor_name || '—' },
                                                    { label: 'Quantity', value: `${Number(detail.quantity).toLocaleString('en-IN')} ${detail.unit}` },
                                                    { label: 'Purchase Date', value: detail.purchase_date || '—' },
                                                    { label: 'Purchase Reference', value: detail.purchase_reference || '—' }
                                                ].map(meta => (
                                                    <div key={meta.label}>
                                                        <div style={{ color: '#64748b', fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase' }}>{meta.label}</div>
                                                        <div style={{ marginTop: '0.2rem', color: '#1e293b', fontSize: '0.82rem', overflowWrap: 'anywhere' }}>{meta.value}</div>
                                                    </div>
                                                ))}
                                            </div>
                                        </article>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '1rem',
                            padding: '0.9rem 1.25rem',
                            borderTop: '1px solid #cbd5e1',
                            background: '#ffffff'
                        }}>
                            <div>
                                {specialEventPdfError && (
                                    <div role="alert" style={{ color: '#b91c1c', fontSize: '0.85rem' }}>
                                        {specialEventPdfError}
                                    </div>
                                )}
                                {!specialEventPdfError && (
                                    <span style={{ color: '#64748b', fontSize: '0.82rem' }}>
                                        {specialEventDetails.length} item {specialEventDetails.length === 1 ? 'entry' : 'entries'}
                                    </span>
                                )}
                            </div>
                            <div style={{ display: 'flex', gap: '0.75rem' }}>
                                <button
                                    type="button"
                                    className="secondary-btn"
                                    disabled={isExportingSpecialEventPdf}
                                    onClick={() => setIsSpecialEventPreviewOpen(false)}
                                >
                                    Close
                                </button>
                                <button
                                    type="button"
                                    className="action-btn"
                                    disabled={isExportingSpecialEventPdf}
                                    onClick={handleSpecialEventPdfDownload}
                                >
                                    {isExportingSpecialEventPdf ? 'Preparing PDF...' : 'Download PDF'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Pivot Table Data */}
            <div className="glass" style={{ padding: '0', overflow: 'hidden' }}>
                {loading ? (
                    <div style={{ textAlign: 'center', padding: '4rem' }}>
                        <div className="loading-spinner"></div>
                        <p style={{ marginTop: '1rem', color: 'var(--text-muted)' }}>Preparing comparative analysis...</p>
                    </div>
                ) : sortedMonths.length === 0 ? (
                    <div style={{ padding: '6rem 2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                        <div style={{ fontSize: '4rem', marginBottom: '1.5rem', opacity: 0.4 }}>📅</div>
                        <p style={{ fontSize: '1.2rem', fontWeight: 500 }}>No consumption data found for the selected period.</p>
                    </div>
                ) : (
                    <div className="table-responsive table-scroll-lg" style={{ overflow: 'auto', maxHeight: '500px', width: '100%' }}>
                        <table className="tracker-table themed-tracker">
                            <thead>
                                <tr>
                                    <th className="sticky-col first-col header-glow" style={{ textAlign: 'left' }}>Item Name</th>
                                    {sortedMonths.map(month => (
                                        <th key={month} className="month-header">
                                            <div style={{ color: 'var(--color-primary)', fontSize: '1rem' }}>{formatMonthName(month)}</div>
                                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'none' }}>
                                                {monthTotals[month] ? `People: ${monthTotals[month].total_people.toLocaleString()}` : 'No Data'}
                                            </div>
                                        </th>
                                    ))}
                                    <th className="sticky-col total-col header-glow">Item Total</th>
                                </tr>
                            </thead>
                            <tbody>
                                {sortedItems.length === 0 ? (
                                    <tr>
                                        <td colSpan={sortedMonths.length + 2} style={{ padding: '3rem 1rem', color: 'var(--text-muted)' }}>
                                            {selectedItem
                                                ? `No consumption data found for "${selectedItem}" in the selected period.`
                                                : 'No consumption data found for the selected period.'}
                                        </td>
                                    </tr>
                                ) : sortedItems.map((item) => (
                                    <tr key={item.name} className="trend-row-item themed-row">
                                        <td className="sticky-col first-col item-name-cell">
                                            {item.name}
                                            <div className="uom-label">UOM: {item.unit}</div>
                                        </td>
                                        {sortedMonths.map(month => {
                                            const mData = item.months[month];
                                            return (
                                                <td key={month} className={`trend-data-cell ${mData ? 'active-cell' : ''}`}>
                                                    {mData ? (
                                                        <div className="total-summary-box">
                                                            <div className="grand-total-amount" style={{ color: 'var(--text-main)', fontWeight: '800' }}>
                                                                ₹{mData.total_cost.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                                                            </div>
                                                            <div className="avg-price-tag" style={{ background: 'var(--gradient-2)', color: 'var(--color-primary)', fontWeight: '700' }}>
                                                                ₹{mData.expense_per_person.toLocaleString(undefined, { maximumFractionDigits: 2 })} / production
                                                            </div>
                                                            <div className="total-qty-label" style={{ marginTop: '2px' }}>
                                                                {mData.net_consumed.toLocaleString()} <span style={{ opacity: 0.6 }}>{item.unit}</span>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <span style={{ opacity: 0.2 }}>—</span>
                                                    )}
                                                </td>
                                            );
                                        })}
                                        <td className="sticky-col total-col row-total-cell">
                                            <div className="total-summary-box">
                                                <div className="grand-total-amount" style={{ color: 'var(--color-success)', fontSize: '1.1rem' }}>
                                                    ₹{item.itemTotalCost.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                                                </div>
                                                <div className="total-qty-label" style={{ fontWeight: '600' }}>
                                                    {item.itemTotalConsumed.toLocaleString()} <span style={{ opacity: 0.6 }}>{item.unit}</span>
                                                </div>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot>
                                <tr className="footer-total-row">
                                    <td className="sticky-col first-col footer-label">MONTHLY TOTAL (₹)</td>
                                    {sortedMonths.map(month => (
                                        <td key={month} className="footer-cell" style={{ textAlign: 'center' }}>
                                            <div style={{ fontWeight: '800', fontSize: '1.1rem' }}>
                                                ₹{(displayedMonthTotals[month]?.total_cost || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                                            </div>
                                            <div style={{ fontSize: '0.7rem', color: 'var(--color-primary)' }}>
                                                Avg: ₹{(displayedMonthTotals[month] && displayedMonthTotals[month].total_people > 0 ? displayedMonthTotals[month].total_cost / displayedMonthTotals[month].total_people : 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                                            </div>
                                        </td>
                                    ))}
                                    <td className="sticky-col total-col grand-total-cell" style={{ textAlign: 'center' }}>
                                        <div style={{ fontSize: '1.2rem' }}>
                                            ₹{Object.values(displayedMonthTotals).reduce((sum, m) => sum + m.total_cost, 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                                        </div>
                                    </td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                )}
            </div>

            <style dangerouslySetInnerHTML={{
                __html: `
                .loading-spinner {
                    width: 40px;
                    height: 40px;
                    border: 4px solid rgba(255,255,255,0.1);
                    border-top: 4px solid var(--color-primary);
                    border-radius: 50%;
                    animation: spin 1s linear infinite;
                    margin: 0 auto;
                }
                @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
                
                .themed-tracker {
                    width: 100% !important;
                    table-layout: auto !important;
                    border-collapse: collapse;
                    color: var(--text-main);
                    background: var(--bg-glass);
                }

                .themed-tracker th, .themed-tracker td {
                    border: 0.5px solid rgba(255, 255, 255, 0.1);
                    padding: 1rem 0.8rem;
                    text-align: center;
                    min-width: 90px !important;
                }

                .themed-tracker thead th {
                    background: var(--bg-navbar);
                    color: var(--text-main);
                    font-weight: 700;
                    text-transform: uppercase;
                    font-size: 0.75rem;
                    letter-spacing: 1px;
                    position: sticky;
                    top: 0;
                    z-index: 15;
                }

                .themed-tracker thead .sticky-col {
                    z-index: 25 !important;
                }

                .header-glow {
                    color: var(--color-secondary) !important;
                    text-shadow: 0 0 8px rgba(0, 150, 214, 0.4);
                }

                .sticky-col {
                    position: sticky;
                    background: var(--bg-navbar) !important;
                    z-index: 10;
                }

                .first-col { left: 0; width: 180px !important; min-width: 180px !important; max-width: 180px !important; text-align: left !important; z-index: 20; padding-left: 1.5rem !important; }
                .total-col { 
                    right: 0; 
                    min-width: 120px !important; 
                    background: var(--bg-navbar) !important;
                    z-index: 20;
                    padding-right: 1.5rem !important;
                }

                .themed-row:hover td {
                    background: var(--bg-glass) !important;
                }
                .themed-row:hover .sticky-col {
                    background: var(--bg-navbar) !important;
                    filter: brightness(1.1);
                }

                .uom-label {
                    color: var(--color-secondary);
                    font-weight: 600;
                    font-size: 0.75rem;
                }

                .item-name-cell {
                    font-weight: 700;
                    font-size: 1.1rem;
                }

                .total-summary-box {
                    display: flex;
                    flex-direction: column;
                    gap: 5px;
                    align-items: center;
                }

                .grand-total-amount { font-size: 1.1rem; }
                .total-qty-label { font-size: 0.75rem; }
                .avg-price-tag { 
                    font-size: 0.65rem; 
                    padding: 2px 8px; 
                    border-radius: 4px;
                    display: inline-block;
                }

                .active-cell { 
                    background: rgba(255, 255, 255, 0.03);
                }

                .footer-total-row td {
                    background: var(--bg-navbar) !important;
                    padding: 1.5rem 1rem;
                    border-top: 2px solid var(--color-primary);
                    font-weight: 800;
                    position: sticky;
                    bottom: 0;
                    z-index: 15;
                }

                .footer-total-row .sticky-col {
                    background: var(--bg-main) !important;
                    z-index: 25 !important;
                }

                .table-scroll-xl {
                    overflow-x: auto;
                    max-width: 100%;
                }
                .table-scroll-xl::-webkit-scrollbar {
                    height: 8px;
                }
                .table-scroll-xl::-webkit-scrollbar-thumb {
                    background: var(--border-glass-bright);
                    border-radius: 4px;
                }

                .item-filter-control {
                    position: relative;
                }

                .item-filter-trigger {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.75rem;
                    text-align: left;
                    cursor: pointer;
                    font: inherit;
                }

                .item-filter-trigger:disabled {
                    cursor: not-allowed;
                    opacity: 0.6;
                }

                .item-filter-menu {
                    position: absolute;
                    top: calc(100% + 0.4rem);
                    left: 0;
                    right: 0;
                    z-index: 40;
                    padding: 0.6rem;
                    border: 1px solid var(--border-glass);
                    border-radius: 12px;
                    background: var(--bg-navbar);
                    box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45);
                }

                .item-filter-search {
                    margin-bottom: 0.5rem;
                }

                .item-filter-options {
                    display: flex;
                    flex-direction: column;
                    gap: 0.2rem;
                    max-height: 240px;
                    overflow-y: auto;
                }

                .item-filter-option {
                    width: 100%;
                    padding: 0.65rem 0.75rem;
                    border: 0;
                    border-radius: 7px;
                    background: transparent;
                    color: var(--text-main);
                    text-align: left;
                    font: inherit;
                    cursor: pointer;
                }

                .item-filter-option:hover,
                .item-filter-option[aria-selected="true"] {
                    background: var(--bg-glass);
                    color: var(--color-primary);
                }

                .item-filter-option:focus-visible {
                    outline: 2px solid var(--color-primary);
                    outline-offset: -2px;
                }

                .item-filter-empty {
                    padding: 0.75rem;
                    color: var(--text-muted);
                    font-size: 0.875rem;
                }
            `}} />
        </div>
    );
};

export default MonthlyKitchenConsumptionReport;
