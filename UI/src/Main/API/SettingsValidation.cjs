'use strict';

function isValidSettingsUpdate(pause, slider, maxFeedRate, disableLimitCatch, editButton) {
    const flags = [pause, slider, disableLimitCatch, editButton];
    return flags.every(value => value == null || typeof value === 'boolean') &&
        (maxFeedRate == null || (Number.isInteger(maxFeedRate) &&
            maxFeedRate >= 0 && maxFeedRate <= 0xffffffff)) &&
        (flags.some(value => value != null) || maxFeedRate != null);
}

module.exports = {isValidSettingsUpdate};
