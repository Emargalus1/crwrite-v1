const crwrite = require("crwrite");
const electron = require("electron");
const path = require('path');
const fs = require('fs');

class FileAPI {

    static Initialize(onLocalMessage) {
        let execPath = path.dirname(process.execPath);
        let filePath;
        
        onLocalMessage('File::OpenFileDialog', function (event) {
            electron.dialog.showOpenDialog({
                //defaultPath: path.join(execPath, 'Cutting Code'),
                properties: ['openFile', 'treatPackageAsDirectory'],
                filters: [{ name: "CR Files", extensions: ["crproj"] }]
            }, function (files) {
                if (files) {
                    filePath = String(files);
                    let error = crwrite.SetCRFile(files[0]);
                    if (error.length === 0) {
                        let returnValue = crwrite.GetJobs();
                        console.log("openfile - returnValue: " + JSON.stringify(returnValue));
                        event.sender.send("ShowJobSelection", returnValue);
                    }
                    else {
                        event.sender.send("InvalidCRFile", files[0], error);
                    }
                }
            });
        });

        onLocalMessage('File::PickNewCRFileDirectory', function (event) {
            electron.dialog.showOpenDialog({
                properties: ['openDirectory']
            }, function (directory) {
                if (directory && directory.length > 0) {
                    event.reply('File::ResponsePickNewCRFileDirectory', directory[0]);
                    let fileName = "New File";
                    filePath = directory[0] + "\\" + fileName + ".crproj";
                    crwrite.CreateNewCRFile(fileName, directory[0]);
                    let returnValue = crwrite.GetJobs()
                    event.sender.send("ShowJobSelection", returnValue);
                } else {
                    event.reply('File::ResponsePickNewCRFileDirectory', null);
                }
            });
        });

        onLocalMessage('File::UploadFileToCRFile', function (event, fileType) {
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
            electron.dialog.showOpenDialog(filePickerArgs, function (files) {
                if (files) {
                    filePath = String(files);
                    let successful = crwrite.AddNewFileToCRFile(filePath, fileType);
                    if (successful) {
                        event.sender.send("FileUploadSuccessful", filePath);
                    } else {
                        event.sender.send("FileUploadFailed");
                    }
                }
            });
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

        onLocalMessage("File::ExportMachineOutput", function (event, output) {
            electron.dialog.showSaveDialog({defaultPath: "Machine Output.txt"}, function (filePath) {
                if (filePath && filePath.length > 0) {
                    crwrite.ExportMachineOutput(filePath, output);
                }
            });
        })

        onLocalMessage("File::GetManualGCodeFileLines", function (event, filePath) {
            let gcodeLines = crwrite.GetManualGCodeFileLines(filePath);
            if (gcodeLines.length > 0) {
                event.reply('File::ResponseGetManualGCodeFileLines', gcodeLines);
            } else {
                event.reply('File::ResponseGetManualGCodeFileLines', "error");
            }
        });

        onLocalMessage('File::OpenGCodeFileDialog', async function (event) {
            let filePath = null;
            try {
                const {canceled, filePaths} = await electron.dialog.showOpenDialog({
                    properties: ['openFile', 'treatPackageAsDirectory'],
                    filters: [{ name: "G-Code Files", extensions: ["*"] }]
                });
                if (!canceled) {
                    filePath = filePaths[0] ?? null;
                }
            } catch (error) {
                console.error("Failed to open the G-code file picker:", error);
            }
            if (!event.sender.isDestroyed()) {
                event.sender.send("GCodeFileSelected", filePath);
            }
        });

        onLocalMessage('File::ExtractAdditionalContent', function (event) {
            let path = electron.dialog.showOpenDialog({ properties: ['openDirectory', 'treatPackageAsDirectory', 'createDirectory'] },
                function (path) {
                    if (path) {
                        electron.shell.openItem(path + "\\.");
                        event.reply('File::ResponseExtractAdditionalContent', crwrite.ExtractAdditionalContentsInto(path[0]));
                    }
                });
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
