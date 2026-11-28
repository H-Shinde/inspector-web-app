jest.mock('../../node_modules/react', () => jest.requireActual('react'));
import { act, fireEvent, render, screen } from '@testing-library/react';
import Messages from '../../src/components/Messages';
jest.mock('../../src/components/InspectorShell', () => ({ children, footer }) => <div>{children}{footer}</div>);
beforeEach(() => {
    URL.createObjectURL = jest.fn(() => 'blob:preview');
    URL.revokeObjectURL = jest.fn();
    HTMLElement.prototype.scrollIntoView = jest.fn();
    Object.defineProperty(global, 'crypto', { configurable: true, value: { randomUUID: () => 'message-id' } });
});
test('removes an accidental attachment before sending', () => {
    const onSend = jest.fn();
    const { container } = render(<Messages onSend={onSend} />);
    const file = new File(['photo'], 'photo.png', { type: 'image/png' });
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [file] } });
    expect(screen.getByLabelText('Send message')).toBeEnabled();
    fireEvent.click(screen.getByLabelText('Remove photo.png'));
    expect(screen.queryByLabelText('Remove photo.png')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Send message')).toBeDisabled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
    expect(onSend).not.toHaveBeenCalled();
});
test('shows upload percentage while an attachment is being sent', () => {
    let progress;
    const onSend = jest.fn((text, files, id, update) => { progress = update; return new Promise(() => {}); });
    const { container } = render(<Messages onSend={onSend} />);
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [new File(['photo'], 'photo.png', { type: 'image/png' })] } });
    fireEvent.click(screen.getByLabelText('Send message'));
    act(() => progress(45));
    expect(screen.getByText('Uploading attachments: 45%')).toBeInTheDocument();
    expect(screen.getByLabelText('Attachment upload progress')).toHaveAttribute('value', '45');
});
test('shows incoming attachment loading and an error with retry', () => {
    render(<Messages messages={[{ id: 1, from: 'admin', createdAt: new Date().toISOString(), attachments: [{ id: 2, type: 'image', name: 'photo.png', url: '/photo' }] }]} />);
    expect(screen.getByText('Loading attachment...')).toBeInTheDocument();
    fireEvent.error(screen.getByAltText('photo.png'));
    expect(screen.getByText('Could not load. Tap to retry.')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('View photo.png'));
    expect(screen.getByText('Loading attachment...')).toBeInTheDocument();
});
