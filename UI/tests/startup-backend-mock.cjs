'use strict';

module.exports = {
    Initialize(callback) {
        setTimeout(() => {
            global.mockBackendReady = true;
            callback();
        }, 300);
    },
    InstallDrivers() {},
    LogString() {},
    SetCRFile() { return 'test fixture'; },
    GetSettings() {
        if (!global.mockBackendReady) throw new Error('Settings accessed before initialization');
        global.mockSettingsRequested = true;
        return {enableEditButton: false};
    },
    HasAdditionalContent: () => false,
    ShouldShowWalkthrough: () => false,
    GetAvailableFirmwareUpdates(callback) { callback([]); },
    GetCNCMillStatus: () => ({connection_status: 0, milling: false}),
    Shutdown() {}
};
