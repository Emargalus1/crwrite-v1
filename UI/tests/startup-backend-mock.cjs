'use strict';

module.exports = {
    Initialize(callback) {
        if (process.env.CRWRITE_TEST_STARTUP_FAILURE === '1') {
            global.mockStartupFailureInjected = true;
            throw new Error('Mock backend initialization failed');
        }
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
    UpdateSettings(settings) {
        (global.mockSettingsUpdates ??= []).push({
            maxFeedRate: settings.maxFeedRate,
            enableEditButton: settings.enableEditButton
        });
    },
    HasAdditionalContent: () => false,
    ShouldShowWalkthrough: () => false,
    GetAvailableFirmwareUpdates(callback) { callback([]); },
    GetAvailableCNCMills: () => [{path: String.raw`\\.\COM9`, serial_number: 'mock-cr1', selected: false}],
    SelectCNCMill(path, serial) {
        (global.mockMillSelections ??= []).push([path, serial]);
    },
    GetCNCMillStatus: () => ({connection_status: 0, milling: false}),
    Shutdown() {}
};
