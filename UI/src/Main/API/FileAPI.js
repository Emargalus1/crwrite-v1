const crwrite = require("crwrite");
const electron = require("electron");
const path = require('path');
const fs = require('fs');

async function pickPath(options) {
    try {
        const {canceled, filePaths} = await electron.dialog.showOpenDialog(options);
        return canceled ? null : filePaths[0] ?? null;
    } catch (error) {
        console.error("Failed to open file picker:", error);
        return null;
    }
}

class FileAPI {

    static Initialize(onLocalMessage) {
        let filePath;

        onLocalMessage('File::OpenFileDialog', async function (event) {
            const selected = await pickPath({
                properties: ['openFile', 'treatPackageAsDirectory'],
                filters: [{ name: "CR Files", extensions: ["crproj"] }]
            });
            if (!selected || event.sender.isDestroyed()) return;

            filePath = selected;
            const error = crwrite.SetCRFile(selected);
            if (error.length === 0) {
                event.sender.send("ShowJobSelection", crwrite.GetJobs());
            } else {
                event.sender.send("InvalidCRFile", selected, error);
            }
        });

        onLocalMessage('File::PickNewCRFileDirectory', async function (event) {
            const directory = await pickPath({properties: ['openDirectory']});
            if (event.sender.isDestroyed()) return;

            event.reply('File::ResponsePickNewCRFileDirectory', directory);
            if (!directory) return;

            const fileName = "New File";
            filePath = path.join(directory, fileName + ".crproj");
            crwrite.CreateNewCRFile(fileName, directory);
            event.sender.send("ShowJobSelection", crwrite.GetJobs());
        });

        onLocalMessage('File::UploadFileToCRFile', async function (event, fileType) {
            let filePickerArgs;
            if (fileType === "image") {
                filePickerArgs = {
                    properties: ['openFile', 'treatPackageAsDirectory'],
                    filters: [{ name: "Image", extensions: ["png", "jpg", "jpeg", "gif", "bmp"] }]
                }
            } else {
                filePickerArgs = {
                    properties: ['openFile', 'treatPackageAsDirectory'],
                    filters: [{ name: "GCode File", extensions: ["txt", "nc", "gcode"] }]
                }
            }
            const selected = await pickPath(filePickerArgs);
            if (!selected || event.sender.isDestroyed()) return;

            filePath = selected;
            if (crwrite.AddNewFileToCRFile(selected, fileType)) {
                event.sender.send("FileUploadSuccessful", selected);
            } else {
                event.sender.send("FileUploadFailed");
            }
        });

        onLocalMessage('File::DoubleClickSetFilePath', function(event, path) {
            filePath = path;
        });

        onLocalMessage("File::GetExistingJobs", function (event) {
            let returnValue = crwrite.GetJobs();
            console.log("returnValue: " + JSON.stringify(returnValue));
            event.reply('File::ResponseGetExistingJobs', returnValue);
        });

        onLocalMessage('File::FetchFilePath', function (event) {
            event.returnValue = filePath;
        })

        onLocalMessage("File::ExportMachineOutput", async function (event, output) {
            try {
                const {canceled, filePath} = await electron.dialog.showSaveDialog({defaultPath: "Machine Output.txt"});
                if (!canceled && filePath && !event.sender.isDestroyed()) {
                    crwrite.ExportMachineOutput(filePath, output);
                }
            } catch (error) {
                console.error("Failed to export machine output:", error);
            }
        });

        onLocalMessage("File::GetManualGCodeFileLines", function (event, filePath) {
            let gcodeLines = crwrite.GetManualGCodeFileLines(filePath);
            if (gcodeLines.length > 0) {
                event.reply('File::ResponseGetManualGCodeFileLines', gcodeLines);
            } else {
                event.reply('File::ResponseGetManualGCodeFileLines', "error");
            }
        });

        onLocalMessage('File::OpenGCodeFileDialog', async function (event) {
            const selected = await pickPath({
                properties: ['openFile', 'treatPackageAsDirectory'],
                filters: [{ name: "G-Code Files", extensions: ["*"] }]
            });
            if (!event.sender.isDestroyed()) {
                event.sender.send("GCodeFileSelected", selected);
            }
        });

        onLocalMessage('File::ExtractAdditionalContent', async function (event) {
            const directory = await pickPath({
                properties: ['openDirectory', 'treatPackageAsDirectory', 'createDirectory']
            });
            if (event.sender.isDestroyed()) return;

            const extracted = directory ? crwrite.ExtractAdditionalContentsInto(directory) : null;
            event.reply('File::ResponseExtractAdditionalContent', extracted);
            if (directory) {
                try {
                    const error = await electron.shell.openPath(directory);
                    if (error) console.error("Failed to open extraction directory:", error);
                } catch (error) {
                    console.error("Failed to open extraction directory:", error);
                }
            }
        });

        onLocalMessage('File::HasAdditionalContent', function (event) {
            event.returnValue = crwrite.HasAdditionalContent();
        });

        onLocalMessage("File::ReadFile", function (event, fileName) {
            console.log("Reading file: " + fileName);
            fs.readFile(fileName, 'utf-8', function (err, data) {
                event.sender.send('File::FileOpened', data);
            });
        });
    }
}

export default FileAPI;
