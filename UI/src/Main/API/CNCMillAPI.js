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
                    if (!["UP", "DOWN", "LEFT", "RIGHT", "PLUNGE", "RETRACT"].includes(direction)) return;
                    if (typeof continuous !== "boolean") return;
                    if (typeof distance_mm !== "number" &&
                        (typeof distance_mm !== "string" || !/^\d+(?:\.\d+)?$/.test(distance_mm.trim()))) return;
                    const parsed_distance = Number(distance_mm);
                    if (!Number.isFinite(parsed_distance) || parsed_distance < 0) return;
                    if (!continuous && parsed_distance === 0) return;

                    // A throw may occur after native acceptance; latch before dispatch.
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
            // Do not admit ordinary commands while jog acceptance is unresolved.
            // Cancellation and realtime stop forwarding remain independent.
            if (jogging) return;
            if (typeof command !== 'string' || command.trim().length === 0) return;
            crwrite.ExecuteCommand(command);
        });

        onLocalMessage('CNC::ExecuteRealtime', function (event, command) {
            if (typeof command !== 'string' || command.length !== 1 || command.charCodeAt(0) > 255) return;
            // Cycle start must not resume motion while jog acceptance is unresolved.
            // Leave hold, reset and status forwarding independent of the jog latch.
            if (jogging && command === '~') return;
            crwrite.ExecuteRealtime(command.charCodeAt(0));
        });

        onLocalMessage('CNC::SetManualEntryMode', function (event, manualEntryModeFlag) {
            // Keep mode changes behind the same unresolved-jog interlock as ordinary commands.
            if (jogging) return;
            if (typeof manualEntryModeFlag !== 'boolean') return;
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
                    // Preserve the IPC response while refusing dispatch during a jog.
                    if (jogging) return null;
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
            if (jogging) return;
            crwrite.ClearG54ThroughG58();
        });

        onLocalMessage('CNC::WcsValueCheck', function (event) {
            event.returnValue = crwrite.WcsValueCheck();
        });
    }
}

export default CNCMillAPI;
