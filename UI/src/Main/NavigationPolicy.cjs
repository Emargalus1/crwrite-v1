'use strict';
// The privileged renderer must not navigate to arbitrary content or create windows.
function restrictNavigation(contents) {
    const deny = event => event.preventDefault();
    contents.on('will-navigate', deny);
    contents.on('will-frame-navigate', deny);
    contents.on('will-redirect', deny);
    contents.on('will-attach-webview', deny);
    contents.setWindowOpenHandler(() => ({action: 'deny'}));
}
module.exports = {restrictNavigation};
