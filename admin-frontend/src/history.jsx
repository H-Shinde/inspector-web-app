import { UpdateBadge } from './updates';
import { listJobs } from './jobsApi';
import { appraisalTypeLabel } from './appraisalTypes';
import { listBids } from './bidsApi';
import LogoutButton from './LogoutButton';
import { useEffect, useRef, useState } from 'react';
import DataTable from 'datatables.net-react';
import DT from 'datatables.net-dt';
import 'datatables.net-dt/css/dataTables.dataTables.css';
import HistoryRecordDetails from './Historyrecorddetails';
import navLogo from './bison_logo_nav.png';
import './history.css';
import { FaFileCsv, FaFilter } from 'react-icons/fa';

DataTable.use(DT);

const fields = [
    ['recordType', 'Type'], ['status', 'Status'], ['previousStatus', 'Previous status'], ['deletedAt', 'Deleted at'], ['appraisalType', 'Appraisal type'],
    ['subjectContactPhone', 'Subject contact phone'], ['date', 'Inspection request date'],
    ['propertyType', 'Type of property'], ['businessName', 'Business name'],
    ['businessAddress', 'Business address'], ['rush', 'Rush'],
    ['name', 'Subject contact name'], ['subjectContactEmail', 'Subject contact email'],
    ['cityStateZip', 'City, State, Zip Code'],
    ['pdf', 'PDF'], ['discount', 'Discount'], ['inspector', 'Assigned inspector'],
];
const summaryFields = ['recordType', 'businessName', 'name', 'date', 'status', 'inspector', 'appraisalType'].map((key) => fields.find(([field]) => field === key));
const columns = summaryFields.map(([data, title]) => ({ data, title, defaultContent: '', render: data === 'appraisalType' ? (value, type) => DT.render.text().display(appraisalTypeLabel(value)) : DT.render.text() }));
const preferredExportFields = new Map([['referenceNumber', 'Reference number'], ...summaryFields, ['totalBid', 'Total bid']]);

function exportRecord({ storedFields, ...record }) {
    return { ...record, ...storedFields };
}

function csvCell(value) {
    const text = value !== null && typeof value === 'object' ? JSON.stringify(value) : String(value ?? '');
    const safeText = /^\s*[=+\-@]/u.test(text) ? `'${text}` : text;
    return `"${safeText.replaceAll('"', '""')}"`;
}

export default function History() {
    const [rows, setRows] = useState([]);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        setError('');
        Promise.all([listBids(controller.signal, true), listJobs(controller.signal, true)]).then(([records, jobs]) => {
            if (controller.signal.aborted) return;
            const bids = records.filter((row) => ['Declined', 'Deleted'].includes(row.status)).map((row) => ({
                ...row, status: 'Declined', rush: row.rush ? 'Yes' : 'No',
                cityStateZip: [row.city, [row.state, row.zipCode].filter(Boolean).join(' ')].filter(Boolean).join(', '),
            }));
            setRows([...jobs.map((job) => ({ ...job, status: job.status === 'Complete' ? 'Completed' : 'Declined' })), ...bids]);
        }).catch((error) => { if (!controller.signal.aborted) setError(error.message); });
        return () => controller.abort();
    }, [attempt]);
    const [menuOpen, setMenuOpen] = useState(false);
    const [filterColumn, setFilterColumn] = useState('all');
    const [filterValue, setFilterValue] = useState('');
    const table = useRef(null);
    const [selectedRecord, setSelectedRecord] = useState(null);
    const closeDetails = () => setSelectedRecord(null);
    const openDetails = (event) => {
        const tr = event.target.closest('tbody tr');
        if (!tr) return;
        const record = table.current?.dt().row(tr).data();
        if (record) setSelectedRecord(record);
    };
    const handleFilter = (column, value) => {
        setFilterColumn(column);
        setFilterValue(value);
        const api = table.current?.dt();
        if (!api) return;
        api.columns().search('');
        api.search('');
        if (column === 'all') api.search(value);
        else api.column(Number(column)).search(value);
        api.draw();
    };
    const exportCsv = () => {
        const records = table.current?.dt().rows({ search: 'applied', order: 'current' }).data().toArray();
        if (!records) return;
        const exportRecords = records.map(exportRecord);
        const keys = new Set(rows.flatMap((row) => Object.keys(exportRecord(row))));
        const exportFields = new Map(preferredExportFields);
        for (const key of [...keys].sort()) {
            if (!exportFields.has(key)) exportFields.set(key, key);
        }
        const headers = [...exportFields];
        const lines = [
            headers.map(([, label]) => csvCell(label)).join(','),
            ...exportRecords.map((record) => headers.map(([field]) => csvCell(record[field])).join(',')),
        ];
        const blob = new Blob(['\uFEFF', lines.join('\r\n'), '\r\n'], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'history.csv';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    };
    return (
        <div className={`frame_home bid_details_page history_page${selectedRecord ? ' job_details_page' : ''}`}>
                <nav className="nav_bar" aria-label="Main navigation">
                    <a href="/Homepage"><img className="bison_logo_nav" src={navLogo} alt="Bison home" /></a>
                    <div className="nav_links">
                        <div><a className="nav_bar_text" href="/Homepage">Bids <UpdateBadge kind="work" /></a></div>
                        <div className="bids_box_selected"><a className="nav_bar_text" href="/History" aria-current="page">History</a></div>
                        {['Inspector', 'Clients', 'Reports', 'Messaging'].map((label) => (
                            <div key={label}><a className="nav_bar_text" href={`/${label}`}>{label}<UpdateBadge kind={label === 'Messaging' ? 'message' : label === 'Bids' ? 'work' : label === 'Inspector' ? 'inspector' : label === 'Clients' ? 'client' : null} /></a></div>
                        ))}
                    </div>
                    <button type="button" className="burger_icon_position" aria-label="Account menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
                        <div className="burger_icon_frame"><div className="top_bun" /><div className="patty" /><div className="bottom_bun" /></div>
                    </button>
                    {menuOpen && <div className="hamburger_dropdown"><a className="dropdown_link" href="/Settings">Settings</a><LogoutButton /></div>}
                </nav>
            <main className="history_content" aria-label="Bid history" hidden={!!selectedRecord}>
                <div className="history_page_heading">
                    <h1>History</h1>
                    {error && <p role="alert">{error} <button type="button" className="bid_back_button" onClick={() => setAttempt((value) => value + 1)}>Retry</button></p>}
                    <p>Review declined bids and jobs and completed jobs.</p>
                </div>
                <section className="bids_panel history_table_container" aria-label="History table">
                <div className="table_top_header history_filter_controls">
                    <details className="history_filter">
                        <summary className="history_filter_button"><FaFilter aria-hidden="true" /> Filter</summary>
                        <fieldset className="history_filter_menu">
                            <legend>Search in</legend>
                            {[['all', 'All columns'], ...summaryFields.map(([, title], index) => [String(index), title])].map(([value, label]) => (
                                <label key={value}>
                                    <input type="radio" name="history-filter-column" value={value} checked={filterColumn === value}
                                        onChange={() => handleFilter(value, filterValue)} />{label}
                                </label>
                            ))}
                        </fieldset>
                    </details>
                    <input className="history_filter_input" aria-label="Filter history" placeholder="Enter filter text…" value={filterValue}
                        onChange={(event) => handleFilter(filterColumn, event.target.value)} />
                    {filterValue && <button type="button" className="history_filter_button" onClick={() => handleFilter('all', '')}>Clear filter</button>}
                    <button type="button" className="history_filter_button history_export_button" disabled={!rows.length} onClick={exportCsv}>
                        <FaFileCsv aria-hidden="true" /> Export CSV
                    </button>
                </div>
                <div className="bids_table_container" role="region" aria-label="Scrollable history table" tabIndex={0} onClick={openDetails} onKeyDown={(event) => {
                    if ((event.key === 'Enter' || event.key === ' ') && event.target.tagName === 'TR') { event.preventDefault(); openDetails(event); }
                }}>
                <DataTable ref={table} data={rows} columns={columns} className="bids_table history_table"
                    options={{
                        createdRow: (row) => { row.tabIndex = 0; row.setAttribute('aria-label', 'View history record details'); },
                        paging: true, searching: true, ordering: true, info: true,
                        scrollX: false, autoWidth: false, pageLength: 10, lengthMenu: [10, 25, 50, 100],
                        order: [[4, 'asc']],
                        layout: { topStart: 'pageLength', topEnd: null, bottomStart: 'info', bottomEnd: 'paging' },
                        language: { emptyTable: 'No completed or declined records yet.', search: 'Search:' },
                    }} />
                </div>
                </section>
            </main>
            {selectedRecord && <HistoryRecordDetails key={`${selectedRecord.recordType}-${selectedRecord.id}`} record={selectedRecord} onBack={closeDetails} />}
            <footer className="bid_page_footer" />
        </div>
    );
}
