import { deleteInspector, resendInspectorInvitation, updateInspector } from './inspectorApi';
import { useUpdatesRefresh } from './updates';
import { RecordUpdateBadge } from './updates';
import { UpdateBadge } from './updates';
import LogoutButton from './LogoutButton';
import { useEffect, useRef, useState } from 'react';
import DataTable from 'datatables.net-react';
import DT from 'datatables.net-dt';
import 'datatables.net-dt/css/dataTables.dataTables.css';
import { FaEnvelope, FaTrash } from 'react-icons/fa';
import navLogo from './bison_logo_nav.png';
import './inspector.css';
import { inspectorFields } from './inspectorFields';
import { selectGlobalInspector } from './inspectorSelection';
import useInspectorDirectory from './useInspectorDirectory';
import InspectorDialog from './InspectorDialog';
import DeleteContactDialog from './DeleteContactDialog';

DataTable.use(DT);

const fields = [['inspectorNumber', '# ID'], ['name', 'Name'], ['cityStateZip', 'Location'], ['status', 'Status']];
const columns = [
    ...fields.map(([data, title]) => ({ data, title, visible: data !== 'id', searchable: data !== 'id', defaultContent: '', render: DT.render.text() })),
    { data: 'rating', title: 'Rating', defaultContent: 0, type: 'num', render: (value, type) => {
        const rating = Math.min(5, Math.max(0, Math.trunc(Number(value) || 0)));
        if (type !== 'display') return rating;
        return `<span class="inspector_rating" role="img" aria-label="${rating ? `${rating} out of 5 stars` : 'Not rated'}" title="${rating ? `${rating} out of 5 stars` : 'Not rated'}"><span class="inspector_rating_filled" aria-hidden="true">${'★'.repeat(rating)}</span><span class="inspector_rating_empty" aria-hidden="true">${'☆'.repeat(5 - rating)}</span></span>`;
    } },
    { data: null, title: 'Actions', orderable: false, searchable: false },
];
const ACTIONS_COLUMN = fields.length + 1;

function InspectorActions({ row, onInvite, onMessage, onRate, onDelete, busy }) {
    return <div className="action_buttons">
        {!row.isRegistered && <button type="button" disabled={busy || !row.is_active} title="Resend invitation" aria-label={`Resend invitation to ${row.email}`} onClick={() => onInvite(row)}>Resend invite</button>}
        <button type="button" title="Message inspector" aria-label={`Message ${row.name}`} onClick={() => onMessage(row)}><FaEnvelope /></button>
        <button type="button" disabled={busy} title="Rate inspector" aria-label={`Rate ${row.name}`} onClick={() => onRate(row)}><span aria-hidden="true">★</span></button>
        <button type="button" disabled={busy} title="Delete inspector" aria-label={`Delete ${row.name || row.email}`} onClick={() => onDelete(row)}><FaTrash aria-hidden="true" /></button>
    </div>;
}

export default function Inspector() {
    const [viewedInspector, setViewedInspector] = useState(null);
    const detailsDialog = useRef(null);
    const table = useRef(null);
    useEffect(() => { if (viewedInspector && !detailsDialog.current.open) detailsDialog.current.showModal(); }, [viewedInspector]);
    const closeDetails = () => { detailsDialog.current.close(); setViewedInspector(null); };
    const openRow = (event) => {
        if (event.target.closest('button, a, input, select')) return;
        const row = event.target.closest('tbody tr');
        if (!row || !table.current) return;
        const inspector = table.current.dt().row(row).data();
        if (inspector) setViewedInspector(inspector);
    };
    const handleRowKeyDown = (event) => {
        if (['Enter', ' '].includes(event.key) && event.target.tagName === 'TR') {
            event.preventDefault();
            openRow(event);
        }
    };
    const { inspectors: rows, setInspectors, loading, error, reload } = useInspectorDirectory(true);
    const [deleting, setDeleting] = useState(null);
    const [deleteNotice, setDeleteNotice] = useState('');
    const askDelete = (inspector) => { setDeleteNotice(''); setDeleting(inspector); };
    useUpdatesRefresh('inspector', reload);
    const [menuOpen, setMenuOpen] = useState(false);
    const [adding, setAdding] = useState(false);
    const [invitationBusy, setInvitationBusy] = useState(false);
    const [invitationNotice, setInvitationNotice] = useState('');
    const [invitationError, setInvitationError] = useState('');
    const invitationMessage = (saved) => saved.invitationDelivery !== 'email'
        ? `Invitation prepared for ${saved.email}. ${saved.invitationDelivery === 'console' ? 'The registration email is shown in the backend terminal.' : 'A development email backend is configured.'} No email was sent to the inbox.`
        : `Invitation emailed to ${saved.email}. The registration link expires in 7 days.`;
    const resend = async (inspector) => {
        if (invitationBusy) return;
        setInvitationBusy(true); setInvitationError(''); setInvitationNotice('');
        try { const saved = await resendInspectorInvitation(inspector.id); setInvitationNotice(invitationMessage(saved)); reload(); }
        catch (error) { setInvitationError(error.message); }
        finally { setInvitationBusy(false); }
    };

    const [editing, setEditing] = useState(null);
    const [ratingBusy, setRatingBusy] = useState(false);
    const [ratingError, setRatingError] = useState('');
    const [ratingTarget, setRatingTarget] = useState(null);
    const [selectedRating, setSelectedRating] = useState(0);
    const ratingDialog = useRef(null);
    useEffect(() => { if (ratingTarget && !ratingDialog.current.open) ratingDialog.current.showModal(); }, [ratingTarget]);
    const closeRating = () => { if (ratingBusy) return; ratingDialog.current.close(); setRatingTarget(null); setRatingError(''); };
    const rateInspector = async (inspector, rating) => {
        if (ratingBusy) return;
        setRatingBusy(true); setRatingError('');
        try { await updateInspector(inspector.id, { rating }); ratingDialog.current.close(); setRatingTarget(null); reload(); }
        catch (error) { setRatingError(error.message); }
        finally { setRatingBusy(false); }
    };
    return (
        <div className="frame_home bid_details_page inspector_page">
            <nav className="nav_bar" aria-label="Main navigation">
                <a href="/Homepage"><img className="bison_logo_nav" src={navLogo} alt="Bison home" /></a>
                <div className="nav_links">
                    {['Bids', 'History', 'Inspector', 'Clients', 'Reports', 'Messaging'].map((label) => (
                        <div key={label} className={label === 'Inspector' ? 'bids_box_selected' : ''}>
                            <a className="nav_bar_text" href={label === 'Bids' ? '/Homepage' : `/${label}`} aria-current={label === 'Inspector' ? 'page' : undefined}>{label}<UpdateBadge kind={label === 'Messaging' ? 'message' : label === 'Bids' ? 'work' : label === 'Inspector' ? 'inspector' : label === 'Clients' ? 'client' : null} /></a>
                        </div>
                    ))}
                </div>
                <button type="button" className="burger_icon_position" aria-label="Account menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
                    <div className="burger_icon_frame"><div className="top_bun" /><div className="patty" /><div className="bottom_bun" /></div>
                </button>
                {menuOpen && <div className="hamburger_dropdown"><a className="dropdown_link" href="/Settings">Settings</a><LogoutButton /></div>}
            </nav>
            <main className="main_content">
                <div className="table_header"><div><h1>Inspectors</h1><p>Manage inspectors and their service locations.</p></div></div>
                {invitationNotice && <p role="status">{invitationNotice}</p>}
                {deleteNotice && <p role="status">{deleteNotice}</p>}
                {invitationError && <p role="alert">{invitationError}</p>}
                {loading && <p role="status">Loading inspectors…</p>}
                {ratingError && <p role="alert">{ratingError}</p>}
                {error && <p role="alert">{error} <button type="button" onClick={reload}>Retry</button></p>}
                <section className="bids_panel" aria-label="Inspectors">
                    <div className="table_top_header">
                        <button type="button" className="add_bid_button" onClick={() => setAdding(true)}>+ Invite Inspector</button>
                    </div>
                    <div className="bids_table_container" onClick={openRow} onKeyDown={handleRowKeyDown}>
                        <DataTable ref={table} data={rows} columns={columns} className="bids_table"
                            slots={{ 1: (data, type, row) => <span>{row.name}{!row.isRegistered && <small style={{ display: 'block' }}>Invitation pending</small>}<RecordUpdateBadge kind="inspector" id={row.id} /></span>, [ACTIONS_COLUMN]: (data, type, row) => <InspectorActions row={row} busy={ratingBusy || invitationBusy} onInvite={resend} onDelete={askDelete} onRate={(inspector) => { setSelectedRating(inspector.rating || 0); setRatingError(''); setRatingTarget(inspector); }}
                                onMessage={(inspector) => {
                                    selectGlobalInspector(inspector.id);
                                    window.location.href = `/Messaging?inspectorId=${encodeURIComponent(inspector.id)}`;
                                }} /> }}
                            options={{ paging: true, searching: true, ordering: true, info: true, pageLength: 10,
                                layout: { topStart: 'pageLength', topEnd: 'search', bottomStart: 'info', bottomEnd: 'paging' },
                                language: { emptyTable: 'No inspectors found.' },
                                createdRow: (row, data) => { row.tabIndex = 0; row.setAttribute('aria-label', `View details for ${data.name}`); } }} />
                    </div>
                </section>
            </main>
            <dialog ref={ratingDialog} className="popup confirm_popup" aria-labelledby="inspector-rating-title" onCancel={(event) => { event.preventDefault(); closeRating(); }}>
                <div className="confirm_body">
                    <h2 id="inspector-rating-title">Rate {ratingTarget?.name}</h2>
                    <p>Choose a rating from 1 to 5 stars.</p>
                    <div role="group" aria-label="Inspector star rating">
                        {[1, 2, 3, 4, 5].map((rating) => <button type="button" key={rating} disabled={ratingBusy} aria-label={`${rating} ${rating === 1 ? 'star' : 'stars'}`} aria-pressed={selectedRating === rating}
                            style={{ background: 'transparent', border: 0, cursor: 'pointer', fontSize: '36px', color: rating <= selectedRating ? '#b77900' : '#64748b' }}
                            onClick={() => setSelectedRating(rating)}>{rating <= selectedRating ? '★' : '☆'}</button>)}
                    </div>
                    <p aria-live="polite">{selectedRating ? `${selectedRating} out of 5` : 'No rating selected'}</p>
                    {ratingError && <p role="alert">{ratingError}</p>}
                </div>
                <div className="actions">
                    <button type="button" className="bid_form_cancel" disabled={ratingBusy} onClick={closeRating}>Cancel</button>
                    <button type="button" className="bid_form_save" disabled={ratingBusy || selectedRating < 1} onClick={() => rateInspector(ratingTarget, selectedRating)}>{ratingBusy ? 'Saving…' : 'Save Rating'}</button>
                </div>
            </dialog>
            <dialog ref={detailsDialog} className="popup inspector_details_popup" aria-labelledby="inspector-details-title"
                onCancel={(event) => { event.preventDefault(); closeDetails(); }}
                onClick={(event) => { if (event.target === event.currentTarget) closeDetails(); }}>
                {viewedInspector && <>
                    <div className="bid_form_header"><h2 id="inspector-details-title">Inspector Details</h2><button type="button" className="bid_form_close" aria-label="Close inspector details" onClick={closeDetails}>×</button></div>
                    <dl className="inspector_details">
                        {[...inspectorFields, ['status', 'Status']].map(([field, label]) => <div key={field}>
                            <dt>{label}</dt><dd>{viewedInspector[field] === '' || viewedInspector[field] == null ? 'Not provided' : field === 'distance' ? `${viewedInspector[field]} miles` : String(viewedInspector[field])}</dd>
                        </div>)}
                    </dl>
                    <div className="actions">
                        <button type="button" className="bid_form_cancel" onClick={closeDetails}>Close</button>
                        <button type="button" className="bid_form_delete" onClick={() => { askDelete(viewedInspector); closeDetails(); }}>Delete Inspector</button>
                        <button type="button" className="bid_form_save" onClick={() => { setEditing(viewedInspector); closeDetails(); }}>Edit Inspector</button>
                    </div>
                </>}
            </dialog>
            {deleting && <DeleteContactDialog title="Delete Inspector" name={deleting.name || deleting.email}
                description="Deleting this inspector also removes their messages."
                onDelete={() => deleteInspector(deleting.id)} onCancel={() => setDeleting(null)}
                onDeleted={() => {
                    setInspectors((previous) => previous.filter((row) => row.id !== deleting.id));
                    setDeleting(null);
                    setDeleteNotice('Inspector has been deleted.');
                    reload();
                }} />}
            {(adding || editing) && <InspectorDialog inspector={editing} onClose={() => { setAdding(false); setEditing(null); }} onSaved={(saved) => { setAdding(false); setEditing(null); reload(); if (saved.invitationDelivery) setInvitationNotice(invitationMessage(saved)); }} />}
            <footer className="bid_page_footer" />
        </div>
    );
}
