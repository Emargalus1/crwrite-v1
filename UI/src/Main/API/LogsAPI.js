const crwrite = require("crwrite");

class FileAPI {
    static Initialize(onLocalMessage) {
        onLocalMessage('Logs::GetLogFile', function (event) {
            event.reply('Logs::ResponseGetLogFile', crwrite.GetLogPath());
        });

        onLocalMessage('Logs::LogString', function (event, string) {
            crwrite.LogString(string);    // I think this can be an array as well: [str1, str2, str3, ...]
        });
    }
}

export default FileAPI;
