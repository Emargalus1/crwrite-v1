import APIUtility from "./APIUtility";

const crwrite = require("crwrite");
var jogging = false;

class CNCMillAPI {
    static Initialize(onLocalMessage) {
        onLocalMessage('CNC::GetAvailableCNCs', function (event) {
            var availableCNCMills = crwrite.GetAvailableCNCMills();
            event.reply("CNC::GetAvailableCNCsResponse", availableCNCMills);
        });
        onLocalMessage('CNC::ChooseCNC', function (_event, path, serialNumber) {
            if (typeof path !== 'string' || typeof serialNumber !== 'string') return;

            const mill = crwrite.GetAvailableCNCMills().find(
                candidate => candidate.path === path && candidate.serial_number === serialNumber
            );
            if (mill) crwrite.SelectCNCMill(mill.path, mill.serial_number);
        });

        onLocalMessage('CNC::Jog', function (event, direction, continuous, distance_mm) {
            if (!jogging) {
                try {
                    const parsed_distance = parseFloat(distance_mm);

                    jogging = true;

                    crwrite.Jog({
                        direction: direction,
                        continuous: continuous,
                        distance_mm: parsed_distance
                    });
                } catch (_) {

                }
            }
        });

        onLocalMessage('CNC::CancelJog', function (event) {
            crwrite.CancelJog();
            jogging = false;
        });

        onLocalMessage('CNC::ExecuteCommand', function (event, command) {
            crwrite.ExecuteCommand(command);
        });

        onLocalMessage('CNC::ExecuteRealtime', function (event, command) {
            crwrite.ExecuteRealtime(command.charCodeAt(0));
        });

        onLocalMessage('CNC::SetManualEntryMode', function (event, manualEntryModeFlag) {
            crwrite.SetManualEntryMode(manualEntryModeFlag);
        });

        onLocalMessage('CNC::GetShuttleKeys', function (event) {
            APIUtility.handleAsyncApiResponse(event, 'CNC::GetShuttleKeys', crwrite.GetJogKeys);
        });

        onLocalMessage('CNC::SetShuttleKeys', function (event, shuttleKeys) {
            event.returnValue = crwrite.SetJogKeys(shuttleKeys);
        });

        onLocalMessage('CNC::GetStatus', function (event) {
            event.sender.send('Jobs::ReadWrites', crwrite.GetReadWrites());
            event.sender.send("CR_UpdateRealtimeStatus", crwrite.GetStatus());
        });

        onLocalMessage('CNC::GetMachineConfig', function (event) {
            APIUtility.handleAsyncApiResponse(
                event,
                'CNC::GetMachineConfig',
                crwrite.GetMachineConfig
            );
        });

        onLocalMessage('CNC::GetCNCMillStatus', function (event) {
            APIUtility.handleAsyncApiResponse(
                event,
                'CNC::GetCNCMillStatus',
                crwrite.GetCNCMillStatus
            );
        });

        onLocalMessage('CNC::UploadGCodeFile', function (event, gCodeFile) {
            APIUtility.handleAsyncApiResponse(
                event,
                'CNC::UploadGCodeFile',
                () => {
                    console.log('-----');
                    console.log(`gCodeFile: ${gCodeFile}`);
                    crwrite.RunManualGCodeFile(gCodeFile);
                    console.log('-----');
                }
            );
        });

        onLocalMessage('CNC::HasNonzeroWCS', function (event) {
            event.returnValue = crwrite.HasNonzeroWCS();
        });

        onLocalMessage('CNC::AllowWcsClearPrompt', function (event) {
            event.returnValue = crwrite.AllowWcsClearPrompt();
        });

        onLocalMessage('CNC::ClearG54ThroughG58', function (event) {
            crwrite.ClearG54ThroughG58();
        });

        onLocalMessage('CNC::WcsValueCheck', function (event) {
            event.returnValue = crwrite.WcsValueCheck();
        });
    }
}

export default CNCMillAPI;
