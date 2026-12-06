import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Inspector from './inspector';
import { listInspectors, createInspector, updateInspector, deleteInspector, resendInspectorInvitation } from './inspectorApi';
jest.mock('./inspectorApi', () => ({ listInspectors: jest.fn(), createInspector: jest.fn(), updateInspector: jest.fn(), deleteInspector: jest.fn(), resendInspectorInvitation: jest.fn() }));
jest.mock('datatables.net-react', () => {
    const React = require('react');
    const Table = React.forwardRef(({ data, slots, columns }, ref) => {
        React.useImperativeHandle(ref, () => ({ dt: () => ({ row: (element) => ({ data: () => data.find((row) => String(row.id) === element.dataset.id) }) }) }));
        return <table><tbody>{data.map((row) => <tr key={row.id} data-id={row.id}><td>{row.name}</td><td>{row.cityStateZip}</td><td>{slots[columns.findIndex((column) => column.title === 'Actions')](null, null, row)}</td></tr>)}</tbody></table>;
    });
    Table.use = () => {}; return Table;
});
jest.mock('datatables.net-dt', () => ({ render: { text: () => undefined } }));
const inspector = { id: 42, name: 'Database Inspector', email: 'inspector@example.com', zipCode: '10001', city: 'New York', state: 'NY', cityStateZip: 'New York, NY 10001', is_active: true };
beforeEach(() => {
    jest.clearAllMocks(); localStorage.clear(); sessionStorage.clear();
    listInspectors.mockResolvedValue({ inspectors: [inspector] });
    createInspector.mockResolvedValue(inspector); updateInspector.mockResolvedValue(inspector);
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    HTMLDialogElement.prototype.close = function () { this.open = false; };
});
test('loads real inspectors and their ZIP-based location', async () => {
    render(<Inspector />);
    expect(await screen.findByText('Database Inspector')).toBeInTheDocument();
    expect(screen.getByText('New York, NY 10001')).toBeInTheDocument();
    expect(screen.queryByText('Alex Morgan')).not.toBeInTheDocument();
});
test('confirms inspector deletion and keeps the dialog open if the inspector is assigned', async () => {
    deleteInspector.mockRejectedValueOnce(new Error('This inspector is assigned to a job.'));
    render(<Inspector />);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Database Inspector' }));
    expect(deleteInspector).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Inspector' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('assigned to a job');
    expect(deleteInspector).toHaveBeenCalledWith(42);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Database Inspector')).toBeInTheDocument();
});
test('creates an inspector using only an email', async () => {
    render(<Inspector />); await screen.findByText('Database Inspector');
    fireEvent.click(screen.getByRole('button', { name: '+ Invite Inspector' }));
    expect(screen.queryByLabelText('Company')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Inspector')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('ZIP')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Distance (miles)')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'new@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send Invite' }));
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Add inspector' })).not.toBeInTheDocument());
    expect(createInspector).toHaveBeenCalledWith({ email: 'new@example.com' });
});
test('preserves entered fields on failure', async () => {
    createInspector.mockRejectedValueOnce(new Error('Unable to save.'));
    render(<Inspector />); await screen.findByText('Database Inspector');
    fireEvent.click(screen.getByRole('button', { name: '+ Invite Inspector' }));
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'new@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send Invite' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to save.');
    expect(screen.getByLabelText('E-mail')).toHaveValue('new@example.com');
});
test('edits an existing inspector location', async () => {
    render(<Inspector />); fireEvent.click(await screen.findByText('Database Inspector'));
    fireEvent.click(screen.getByRole('button', { name: 'Edit Inspector' }));
    fireEvent.change(screen.getByLabelText('ZIP'), { target: { value: '11201' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Inspector' }));
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Edit inspector' })).not.toBeInTheDocument());
    expect(updateInspector).toHaveBeenCalledWith(42, expect.objectContaining({ zipCode: '11201' }));
});

test('resends an invitation and confirms email delivery', async () => {
    resendInspectorInvitation.mockResolvedValueOnce({ ...inspector, invitationDelivery: 'email' });
    render(<Inspector />);
    fireEvent.click(await screen.findByRole('button', { name: `Resend invitation to ${inspector.email}` }));
    expect(resendInspectorInvitation).toHaveBeenCalledWith(inspector.id);
    expect(await screen.findByText(`Invitation emailed to ${inspector.email}. The registration link expires in 7 days.`)).toBeInTheDocument();
});

test('shows resend failures and lets the administrator retry', async () => {
    resendInspectorInvitation.mockRejectedValueOnce(new Error('Unable to email the invitation.'));
    render(<Inspector />);
    fireEvent.click(await screen.findByRole('button', { name: `Resend invitation to ${inspector.email}` }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to email the invitation.');
    expect(screen.getByRole('button', { name: `Resend invitation to ${inspector.email}` })).toBeEnabled();
});
