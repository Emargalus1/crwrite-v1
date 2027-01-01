#include "MillFinder.h"
#include <ntddser.h>
#include "MillException.h"
#include <Common/Util/StringUtil.h>
#include <Common/Logger.h>

class DeviceInfo
{
public:
	static DeviceInfo GetDeviceInfo()
	{
		HDEVINFO info = SetupDiGetClassDevsA(&GUID_DEVINTERFACE_COMPORT, nullptr, nullptr, DIGCF_PRESENT | DIGCF_DEVICEINTERFACE);
		return DeviceInfo(info);
	}

	~DeviceInfo()
	{
		if (devInfo != INVALID_HANDLE_VALUE)
		{
			SetupDiDestroyDeviceInfoList(devInfo);
		}
	}

	explicit DeviceInfo(HDEVINFO info) : devInfo(info) { }
	DeviceInfo(const DeviceInfo&) = delete;

	HDEVINFO devInfo;
};

//#define USE_MOCK_GRBL

#ifdef USE_MOCK_GRBL

std::list<CNCMill> MillFinder::GetAvailableCNCMills() const { 
	std::list<CNCMill> availableCNCMills;
	availableCNCMills.push_back(CNCMill("\\MockCNCMill\\", "#12345"));
	return availableCNCMills;
}

#else

std::list<CNCMill> MillFinder::GetAvailableCNCMills() const
{
	std::list<CNCMill> availableCNCMills;

	DeviceInfo hdi = DeviceInfo::GetDeviceInfo();
	if (hdi.devInfo != INVALID_HANDLE_VALUE)
	{
		SP_DEVINFO_DATA spdid;
		spdid.cbSize = sizeof(SP_DEVINFO_DATA);

		int i = 0;
		while (true)
		{
			if (!SetupDiEnumDeviceInfo(hdi.devInfo, i, &spdid))
			{
				const DWORD err = GetLastError();
				if (err == ERROR_NO_MORE_ITEMS)
				{
					break;
				}
				else
				{
					throw MillException(MillException::NO_ACCESS, std::to_string(err));
				}
			}
			CHAR nameBuf[MAX_PATH];
			CHAR serialBuf[MAX_PATH];
			DWORD valueType;
			DWORD valueSize;
			if (SetupDiGetDeviceRegistryPropertyA(hdi.devInfo, &spdid, SPDRP_FRIENDLYNAME, &valueType, reinterpret_cast<PBYTE>(nameBuf), sizeof(nameBuf), &valueSize)
				&& valueType == REG_SZ
				&& SetupDiGetDeviceInstanceIdA(hdi.devInfo, &spdid, serialBuf, sizeof(serialBuf), &valueSize))
			{
				static const std::regex legacyName(R"(^Arduino Uno \((COM[1-9][0-9]*)\)$)");
				static const std::regex serialName(R"(\((COM[1-9][0-9]*)\)$)");
				static const std::regex unoInstance(R"(^USB\\VID_2341&PID_0043\\[^\\]+$)", std::regex::icase);
				std::smatch port;
				const std::string name(nameBuf);
				const std::string instance(serialBuf);
				const bool legacy = std::regex_match(name, port, legacyName);

				// The Uno USB ID can also belong to a non-CNC board. Require
				// selection before opening any newly discovered generic port.
				if (legacy || (std::regex_match(instance, unoInstance) && std::regex_search(name, port, serialName)))
				{
					const std::string serial = instance.substr(instance.find_last_of('\\') + 1);
					availableCNCMills.emplace_back("\\\\.\\" + port[1].str(), serial, legacy);
				}
			}

			++i;
		}
	}

	return availableCNCMills;
}

#endif	// USE_MOCK_GRBL
