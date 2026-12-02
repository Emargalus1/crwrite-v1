const crwrite = require("crwrite");

class WalkthroughAPI {
    static Initialize(onLocalMessage) {
        onLocalMessage('Walkthrough::ShouldDisplay', function (event, walkthroughType) {
            if (crwrite.ShouldShowWalkthrough(walkthroughType)) {
                event.reply('Walkthrough::ResponseShouldDisplay');
            }
        });
        onLocalMessage('Walkthrough::SetShowWalkthrough', function (event, walkthroughType, value) {
            event.returnValue = crwrite.SetShowWalkthrough(walkthroughType, value);
        });
    }
}

export default WalkthroughAPI;
