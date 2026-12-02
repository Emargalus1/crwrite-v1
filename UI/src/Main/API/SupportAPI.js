const crwrite = require("crwrite");
import packageMetadata from '../../../package.json'; const {version} = packageMetadata;

class SupportAPI {

    static Initialize(onLocalMessage) {
        onLocalMessage('Support::SendRequest', function (event, name, email, description, includeLogs) {
            crwrite.SendCustomerSupportRequest(name, email, description, version, includeLogs, (error) => {
                event.sender.send('Support::SendRequestResponse', error);
            });
        });
    }
}

export default SupportAPI;

