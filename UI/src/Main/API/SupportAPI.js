const crwrite = require("crwrite");
const electron = require("electron");
import packageMetadata from '../../../package.json'; const {version} = packageMetadata;

class SupportAPI {

    static Initialize() {
        electron.ipcMain.on('Support::SendRequest', function (event, name, email, description, includeLogs) {
            crwrite.SendCustomerSupportRequest(name, email, description, version, includeLogs, (error) => {
                event.sender.send('Support::SendRequestResponse', error);
            });
        });
    }
}

export default SupportAPI;

