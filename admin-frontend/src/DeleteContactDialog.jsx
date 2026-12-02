import { useEffect, useId, useRef, useState } from 'react';

export default function DeleteContactDialog({ title, name, description, onDelete, onCancel, onDeleted }) {
    const dialog = useRef(null);
    const titleId = useId();
    const pending = useRef(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!dialog.current.open) dialog.current.showModal();
    }, []);

    const cancel = () => {
        if (pending.current) return;
        dialog.current.close();
        onCancel();
    };
    const confirm = async () => {
        if (pending.current) return;
        pending.current = true;
        setBusy(true);
        setError('');
        try {
            await onDelete();
        } catch (error) {
            setError(error.message || 'Unable to delete. Please try again.');
            pending.current = false;
            setBusy(false);
            return;
        }
        dialog.current.close();
        onDeleted();
    };

    return (
        <dialog ref={dialog} className="popup confirm_popup" aria-labelledby={titleId}
            onCancel={(event) => { event.preventDefault(); cancel(); }}>
            <div className="confirm_body">
                <h2 id={titleId}>{title}?</h2>
                <p>Delete {name}?</p>
                <p>{description}</p>
                {error && <p role="alert">{error}</p>}
            </div>
            <div className="actions">
                <button type="button" className="bid_form_cancel" autoFocus disabled={busy} onClick={cancel}>Cancel</button>
                <button type="button" className="bid_form_delete" disabled={busy} onClick={confirm}>{busy ? 'Deleting…' : title}</button>
            </div>
        </dialog>
    );
}
