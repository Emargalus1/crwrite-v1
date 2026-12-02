const bridge = window.crwrite;
const subscriptions = new Map();

function subscribe(channel, callback, once) {
    const listeners = subscriptions.get(channel) ?? [];
    const entry = {callback};
    entry.unsubscribe = bridge.subscribe(channel, (...args) => {
        if (once) removeSubscription(channel, entry);
        callback(undefined, ...args);
    });
    listeners.push(entry);
    subscriptions.set(channel, listeners);
}

function removeSubscription(channel, entry) {
    entry.unsubscribe();
    const listeners = subscriptions.get(channel).filter(listener => listener !== entry);
    if (listeners.length === 0) subscriptions.delete(channel);
    else subscriptions.set(channel, listeners);
}

export const ipcRenderer = {
    send: (channel, ...args) => bridge.send(channel, ...args),
    sendSync: (channel, ...args) => bridge.sendSync(channel, ...args),
    on: (channel, callback) => subscribe(channel, callback, false),
    once: (channel, callback) => subscribe(channel, callback, true),
    removeListener(channel, callback) {
        const entry = subscriptions.get(channel)?.findLast(listener => listener.callback === callback);
        if (entry) removeSubscription(channel, entry);
    },
    removeAllListeners(channel) {
        const listeners = subscriptions.get(channel) ?? [];
        for (const entry of listeners) entry.unsubscribe();
        subscriptions.delete(channel);
    }
};

export const shell = {
    openExternal: url => bridge.send('System::OpenExternal', url)
};
