import { listJobs } from './jobsApi';
jest.mock('./jobsApi', () => ({ listJobs: jest.fn() }));
import { fireEvent, render, screen, within, act } from '@testing-library/react';
import History from './history';
import { listBids } from './bidsApi';
jest.mock('./bidsApi', () => ({ listBids: jest.fn() }));

jest.mock('./ItemImage', () => () => null);
jest.mock('datatables.net-dt', () => ({ render: { text: () => (value) => value } }));

const mockRows = jest.fn();
jest.mock('datatables.net-react', () => {
    const React = require('react');
    const Table = React.forwardRef(({ data, columns }, ref) => {
        React.useImperativeHandle(ref, () => ({ dt: () => ({
            row: (tr) => ({ data: () => data[Number(tr.dataset.index)] }),
            rows: mockRows,
        }) }));
        return <table><thead><tr>{columns.map((column) => <th key={column.data}>{column.title}</th>)}</tr></thead>
            <tbody>{data.map((record, index) => <tr key={index} data-index={index} tabIndex={0}>{columns.map((column) => <td key={column.data}>{record[column.data]}</td>)}</tr>)}</tbody></table>;
    });
    Table.use = jest.fn();
    return Table;
});

test('exports all record fields for filtered history rows', async () => {
    const row = {
        id: 3, referenceNumber: 'JOB-000003', recordType: 'Job', businessName: 'Example, "Co"',
        name: '=2+2', status: 'Completed', totalBid: '1250.00',
        storedFields: { status: 'Complete', owner_id: 8, items: [{ name: 'Forklift', qty: '2' }] },
    };
    listJobs.mockResolvedValueOnce([row]);
    listBids.mockResolvedValueOnce([{ id: 12, status: 'Declined', storedFields: { referenceCode: 'BID-12' } }]);
    mockRows.mockReturnValue({ data: () => ({ toArray: () => [row] }) });
    let downloaded;
    const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { downloaded = this.download; });
    const { createObjectURL, revokeObjectURL } = URL;
    URL.createObjectURL = jest.fn(() => 'blob:history');
    URL.revokeObjectURL = jest.fn();
    try {
        render(<History />);
        await screen.findByText('Example, "Co"');
        jest.useFakeTimers();
        fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
        expect(downloaded).toBe('history.csv');
        expect(mockRows).toHaveBeenCalledWith({ search: 'applied', order: 'current' });
        const [[blob]] = URL.createObjectURL.mock.calls;
        jest.runOnlyPendingTimers();
        jest.useRealTimers();
        const csv = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsText(blob);
        });
        expect(csv).toContain('"Reference number","Type","Business name"');
        expect(csv).toContain('"JOB-000003","Job","Example, ""Co""","\'=2+2"');
        expect(csv).toContain('"1250.00"');
        expect(csv).toContain('"items","owner_id","referenceCode"');
        expect(csv).toContain('"Complete"');
        expect(csv).toContain('"[{""name"":""Forklift"",""qty"":""2""}]"');
        expect(csv).not.toContain('BID-12');
    } finally {
        jest.useRealTimers();
        click.mockRestore();
        URL.createObjectURL = createObjectURL;
        URL.revokeObjectURL = revokeObjectURL;
    }
});

beforeEach(() => {
    listBids.mockResolvedValue([]);
    sessionStorage.clear();
    HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
    HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
    listJobs.mockResolvedValue([{ id: 3, recordType: 'Job', name: 'Avery', businessName: 'Example Co', status: 'Deleted', sourceBidId: 42, items: [{ name: 'Visible equipment', make: 'Toyota' }], subjectContactEmail: 'avery@example.com' }]);
});

test('lists records with Declined or Completed status only', async () => {
    listJobs.mockResolvedValue([{ id: 3, recordType: 'Job', name: 'Avery', businessName: 'Example Co', status: 'Deleted' }, { id: 4, recordType: 'Job', name: 'Jordan', businessName: 'Done Co', status: 'Complete' }]);
    sessionStorage.setItem('availableJobs', JSON.stringify([{ id: 5, name: 'Active', businessName: 'Active Co', status: 'Assigned' }]));
    await act(async () => { render(<History />); });
    expect(screen.getAllByRole('columnheader')).toHaveLength(7);
    expect(screen.getByText('Declined')).toBeInTheDocument();
    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(screen.queryByText('Active Co')).not.toBeInTheDocument();
});

test('clicking a record opens a read-only details page instead of a popup', async () => {
    await act(async () => { render(<History />); });
    fireEvent.click(screen.getByText('Example Co'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Job Information' })).toBeInTheDocument();
    expect(screen.getByDisplayValue('avery@example.com')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Status' })).toHaveValue('Declined');
    const inputs = screen.getAllByRole('textbox');
    expect(inputs.length).toBeGreaterThan(0);
    inputs.forEach((input) => expect(input).toHaveAttribute('readonly'));
    for (const section of ['Item Appraisal', 'Valuation & Fees', 'Items', 'Assigned Inspector']) {
        expect(screen.getByRole('button', { name: section })).toBeInTheDocument();
    }
    fireEvent.click(screen.getByRole('button', { name: 'Items' }));
    expect(screen.getByText('Visible equipment')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add item|Upload CSV|Delete/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'View Visible equipment' }));
    expect(screen.getByLabelText('Make')).toHaveAttribute('readonly');
    expect(screen.getByLabelText('Make')).toHaveValue('Toyota');
    fireEvent.click(screen.getByRole('button', { name: /Back to History/ }));
    expect(screen.queryByRole('heading', { level: 1, name: 'Items' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'History' })).toBeInTheDocument();
});

test('opens details from the keyboard', async () => {
    await act(async () => { render(<History />); });
    fireEvent.keyDown(screen.getByText('Example Co').closest('tr'), { key: 'Enter' });
    expect(screen.getByRole('heading', { level: 1, name: 'Job Information' })).toBeInTheDocument();
});

test('loads declined bids from Django and preserves the read-only details page', async () => {
    listBids.mockResolvedValueOnce([{ id: 52, recordType: 'Bid', status: 'Declined', name: 'Server Subject', businessName: 'Server Bid', appraisalType: 'Business Valuation (BV)', clientEmail: 'client@example.com' }]);
    render(<History />);
    fireEvent.click(await screen.findByText('Server Bid'));
    expect(screen.getByRole('heading', { level: 1, name: 'Bid Information' })).toBeInTheDocument();
    expect(screen.getByLabelText('Client Email')).toHaveValue('client@example.com');
    expect(screen.getByLabelText('Client Email')).toHaveAttribute('readonly');
});
