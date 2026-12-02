const crwrite = require("crwrite");
const {open} = require('node:fs/promises');
const {shell} = require('electron');

const previewLimit = 1024 * 1024;
const messageLimit = 16 * 1024;

class LogsAPI {
    static Initialize(onLocalMessage) {
        onLocalMessage('Logs::GetPreview', async function (event) {
            let preview = '';
            try {
                const file = await open(crwrite.GetLogPath(), 'r');
                try {
                    const {size} = await file.stat();
                    const buffer = Buffer.alloc(Math.min(size, previewLimit));
                    const {bytesRead} = await file.read(buffer, 0, buffer.length, Math.max(0, size - previewLimit));
                    preview = buffer.toString('utf8', 0, bytesRead);
                } finally {
                    await file.close();
                }
            } catch (error) {
                console.error('Unable to read CRWrite log:', error.message);
            }
            if (!event.sender.isDestroyed()) event.reply('Logs::Preview', preview);
        });

        onLocalMessage('Logs::OpenLogFile', async function () {
            try {
                const error = await shell.openPath(crwrite.GetLogPath());
                if (error) console.error('Unable to open CRWrite log:', error);
            } catch (error) {
                console.error('Unable to open CRWrite log:', error.message);
            }
        });

        onLocalMessage('Logs::LogString', function (_event, message) {
            if (typeof message !== 'string') return;
            crwrite.LogString(message.slice(0, messageLimit));
        });
    }
}

export default LogsAPI;
