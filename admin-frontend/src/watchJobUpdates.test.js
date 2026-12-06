import { watchJobUpdates } from './watchJobUpdates';

const originalEventSource = window.EventSource;
let stream;

beforeEach(() => {
    jest.useFakeTimers();
    window.EventSource = class extends EventTarget {
        close = jest.fn();
        constructor() {
            super();
            stream = this;
        }
    };
});

afterEach(() => {
    jest.useRealTimers();
    window.EventSource = originalEventSource;
});

test('polls through connection failures and checks for silent stalls after reconnect', async () => {
    const refresh = jest.fn();
    const stop = watchJobUpdates('/api/job-events/', refresh);
    stream.dispatchEvent(new Event('open'));
    stream.dispatchEvent(new Event('jobs-changed'));
    expect(refresh).toHaveBeenCalledTimes(1);
    await Promise.resolve();

    stream.dispatchEvent(new Event('error'));
    jest.advanceTimersByTime(2000);
    stream.dispatchEvent(new Event('error'));
    jest.advanceTimersByTime(1000);
    expect(refresh).toHaveBeenCalledTimes(2);
    await Promise.resolve();

    stream.dispatchEvent(new Event('open'));
    stream.dispatchEvent(new Event('jobs-changed'));
    expect(refresh).toHaveBeenCalledTimes(3);
    await Promise.resolve();
    jest.advanceTimersByTime(14999);
    expect(refresh).toHaveBeenCalledTimes(3);
    jest.advanceTimersByTime(1);
    expect(refresh).toHaveBeenCalledTimes(4);

    stop();
    jest.advanceTimersByTime(30000);
    window.dispatchEvent(new Event('focus'));
    expect(stream.close).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledTimes(4);
});

test('polls without EventSource and stops when the live session expires', () => {
    const refresh = jest.fn();
    const onExpired = jest.fn();
    watchJobUpdates('/api/inspector/events/', refresh, onExpired);
    stream.dispatchEvent(new Event('session-expired'));
    jest.advanceTimersByTime(3000);
    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(refresh).not.toHaveBeenCalled();

    window.EventSource = undefined;
    const stop = watchJobUpdates('/api/inspector/events/', refresh);
    jest.advanceTimersByTime(3000);
    expect(refresh).toHaveBeenCalledTimes(1);
    stop();
});
